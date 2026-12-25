FROM public.ecr.aws/docker/library/node:26.15.1-trixie-slim AS conversion

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl jq && \
    rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Install pnpm explicitly (Node 26 no longer bundles Corepack).
RUN npm install -g --ignore-scripts pnpm@12.30.1 && npm cache clean --force

# Install only the locked conversion dependencies, not validators or unused formats.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile --prod --no-optional --ignore-scripts && \
    pnpm store prune

ENV PATH="/app/node_modules/.bin:${PATH}"

# Copy all application scripts
COPY scripts/ scripts/

# Copy connector configuration
COPY connector-config.yaml .

# Make scripts executable
RUN chmod +x scripts/*.sh

# Set the working directory for output
ENV WORK_DIR=/app/build

# Allow passing BRANCH as environment variable
# Usage: docker run -e BRANCH=feature-branch ...

# Skip validation by default since paconn authentication is not supported in Docker
ENTRYPOINT ["scripts/run_pipeline.sh", "--skip-validate"]

# Opt-in developer image; none of these tools are in the default conversion image.
FROM conversion AS validation
RUN apt-get update && apt-get install -y --no-install-recommends default-jre-headless && \
    rm -rf /var/lib/apt/lists/* && \
    pnpm install --frozen-lockfile --no-optional --ignore-scripts && \
    pnpm store prune
COPY openapitools.json .
COPY tests/ tests/
ENTRYPOINT ["scripts/run_pipeline.sh", "--skip-paconn"]

FROM conversion AS runtime
