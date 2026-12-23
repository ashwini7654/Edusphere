# ==============================================================================
# EduSphere API — Multi-stage Node.js 22 Alpine Dockerfile (non-root)
# Build from repo root:
#   docker build -f apps/api/Dockerfile -t edusphere-api .
# ==============================================================================

FROM node:22-alpine AS builder
WORKDIR /app

# Copy workspace manifests for reproducible installs
COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/

RUN npm ci --workspace=@edusphere/api --include-workspace-root=false

COPY apps/api/tsconfig.json apps/api/tsconfig.build.json ./apps/api/
COPY apps/api/src ./apps/api/src
COPY apps/api/db ./apps/api/db

RUN npm run build --workspace=@edusphere/api

# Remove dev dependencies before copying into final runtime stage
RUN npm prune --omit=dev --workspace=@edusphere/api

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

# Copy runtime files owned by built-in non-root `node` user
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=builder --chown=node:node /app/apps/api/db ./apps/api/db

USER node
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "apps/api/dist/server.js"]
