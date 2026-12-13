FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /workspace

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN npm install --global "$(node -p "require('./package.json').packageManager")"
COPY apps/api/package.json apps/api/
COPY packages/ packages/
RUN --mount=type=cache,target=/pnpm/store \
    pnpm --filter 'api...' install --frozen-lockfile --store-dir /pnpm/store
COPY apps/api/ apps/api/
RUN pnpm db:generate && pnpm --filter api build

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build /workspace/node_modules ./node_modules
COPY --from=build /workspace/packages/db ./packages/db
COPY --from=build /workspace/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /workspace/apps/api/dist ./apps/api/dist
COPY --from=build /workspace/apps/api/package.json ./apps/api/
COPY --from=build /workspace/apps/api/scripts/neon-target.ts ./apps/api/scripts/
USER node
EXPOSE 8000
CMD ["node", "apps/api/dist/index.js"]
