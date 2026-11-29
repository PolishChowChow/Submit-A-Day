# Production image of the API. Build context is server/ only, so mobile/ never goes in:
#   docker build -t submit-a-day-api server
# The image has compiled JS (dist/) + production dependencies; no TypeScript, tests or .env.
# Configuration comes from environment variables at `docker run` / compose time.

# --- build: compile TypeScript, then drop dev dependencies ---------------------------------
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# --- runtime --------------------------------------------------------------------------------
FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app

COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist

# Not root.
USER node
EXPOSE 4001

# /api/health checks the database too (503 when MySQL is unreachable).
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-4001}/api/health" > /dev/null || exit 1

# Pending migrations run on boot (DB_SYNCHRONIZE is off in production), then it listens.
CMD ["node", "dist/main.js"]
