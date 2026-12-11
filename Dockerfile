# Table Heat — one container image (Node 22, Hono server + built React UI).
# Contract: HTTP on 0.0.0.0:$PORT (3000), GET /healthz -> 200, TLS at ingress.
# Secrets (OPENAI_API_KEY) are injected at runtime only.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json vite.config.ts ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
# Actor and judge prompts are read from the docs at runtime (single source of truth).
COPY docs/PERSONAS.md docs/SCORING.md ./docs/
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3000}/healthz" || exit 1
CMD ["node", "dist/server.js"]
