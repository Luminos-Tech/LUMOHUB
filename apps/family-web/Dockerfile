FROM node:20-alpine AS deps
WORKDIR /repo
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/family-shared/package.json ./packages/family-shared/
COPY apps/family-web/package.json ./apps/family-web/
COPY apps/family-mobile/package.json ./apps/family-mobile/
RUN pnpm install --frozen-lockfile --filter @lumohub/family-web...

FROM deps AS builder
COPY packages/family-shared ./packages/family-shared
COPY apps/family-web ./apps/family-web
RUN pnpm --filter @lumohub/family-web run build

FROM node:20-alpine AS runner
ENV NODE_ENV=production
WORKDIR /repo/apps/family-web

RUN mkdir -p /repo/packages /repo/apps && chown -R node:node /repo
COPY --chown=node:node --from=builder /repo/node_modules /repo/node_modules
COPY --chown=node:node --from=builder /repo/packages/family-shared /repo/packages/family-shared
COPY --chown=node:node --from=builder /repo/apps/family-web /repo/apps/family-web

USER node
EXPOSE 3000
CMD ["npx", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
