FROM node:22-bookworm AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
COPY apps/cms-server/package.json apps/cms-server/
COPY packages/contracts/package.json packages/contracts/
COPY packages/prisma/package.json packages/prisma/
COPY libs/common/package.json libs/common/
COPY libs/auth/package.json libs/auth/
COPY libs/config/package.json libs/config/
COPY libs/content/package.json libs/content/
COPY libs/publish/package.json libs/publish/
COPY libs/media/package.json libs/media/
COPY libs/interaction/package.json libs/interaction/
COPY libs/analytics/package.json libs/analytics/
COPY libs/scheduler/package.json libs/scheduler/
COPY apps/admin-web/package.json apps/admin-web/
RUN npm install --ignore-scripts

COPY tsconfig.base.json ./
COPY scripts ./scripts
COPY packages ./packages
COPY libs ./libs
COPY apps/cms-server ./apps/cms-server
RUN npm run prisma:generate && npm run build:server

FROM node:22-bookworm-slim AS runner
ENV NODE_ENV=production
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
COPY apps/cms-server/package.json apps/cms-server/
COPY packages/contracts/package.json packages/contracts/
COPY packages/prisma/package.json packages/prisma/
COPY libs/common/package.json libs/common/
COPY libs/auth/package.json libs/auth/
COPY libs/config/package.json libs/config/
COPY libs/content/package.json libs/content/
COPY libs/publish/package.json libs/publish/
COPY libs/media/package.json libs/media/
COPY libs/interaction/package.json libs/interaction/
COPY libs/analytics/package.json libs/analytics/
COPY libs/scheduler/package.json libs/scheduler/
COPY apps/admin-web/package.json apps/admin-web/
RUN npm install --omit=dev --ignore-scripts && npm cache clean --force

COPY --from=builder /app/apps/cms-server/dist ./apps/cms-server/dist
COPY --from=builder /app/packages/prisma ./packages/prisma

RUN mkdir -p /data/db /data/media /data/backup /data/report
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD curl -fsS http://localhost:3000/api/v1/health || exit 1
CMD ["node", "apps/cms-server/dist/apps/cms-server/src/main.js"]
