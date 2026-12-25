'use strict';

const fs = require('node:fs');
const path = require('node:path');

function isInsideRoot(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function assertContainedPath(root, target, reference) {
  const resolvedRoot = path.resolve(root);
  const resolvedTarget = path.resolve(target);
  const relative = path.relative(resolvedRoot, resolvedTarget);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`Schema reference leaves the specification directory: ${reference}`);
  }

  const realRoot = fs.realpathSync(resolvedRoot);
  let current = realRoot;
  let deepestExisting = realRoot;
  for (const segment of relative.split(path.sep)) {
    current = path.join(current, segment);
    let stat;
    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if (error && error.code === 'ENOENT') {
        break;
      }
      throw error;
    }
    if (stat.isSymbolicLink()) {
      throw new Error(`Schema reference traverses a symlink and may leave the specification directory: ${reference}`);
    }
    deepestExisting = current;
  }

  const realExisting = fs.realpathSync(deepestExisting);
  if (realExisting !== realRoot && !isInsideRoot(realRoot, realExisting)) {
    throw new Error(`Schema reference leaves the specification directory: ${reference}`);
  }
  return relative;
}

function localSchemaFiles(document) {
  const files = new Set();
  const visited = new WeakSet();
  function visit(value) {
    if (!value || typeof value !== 'object' || visited.has(value)) return;
    visited.add(value);
    if (Object.hasOwn(value, '$ref')) {
      const reference = value.$ref;
      if (typeof reference !== 'string' || reference.trim() !== reference) {
        throw new Error(`Invalid schema reference: ${JSON.stringify(reference)}`);
      }
      if (reference && !reference.startsWith('#')) {
        const file = decodeURIComponent(reference.split('#')[0]);
        if (!file || /^[a-z][a-z0-9+.-]*:/i.test(file) || /^[\\/]/.test(file) ||
            file.includes('\\') || file.includes('?') || /[\u0000-\u001f]/.test(file)) {
          throw new Error(`Only local relative schema references are supported: ${reference}`);
        }
        files.add(file);
      }
    }
    for (const child of Object.values(value)) visit(child);
  }
  visit(document);
  return [...files];
}

module.exports = { assertContainedPath, localSchemaFiles };
