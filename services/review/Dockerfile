# Built from the repo root: fly deploy --config services/review/fly.toml --dockerfile services/review/Dockerfile
FROM node:24-slim
WORKDIR /app

# npm needs every workspace manifest to read the lockfile, but only the checker's packages get installed.
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/admin/package.json apps/admin/
COPY packages/core/package.json packages/core/
COPY packages/ui/package.json packages/ui/
COPY services/review/package.json services/review/
RUN npm ci --omit=dev --ignore-scripts -w @pictionary/review

COPY packages/core/src/rules packages/core/src/rules
COPY services/review/server.mjs services/review/

ENV NODE_ENV=production REVIEW_HTTP_PORT=8080 PICTIONARY_DATA_DIR=/tmp/pictionary
EXPOSE 8080
CMD ["node", "services/review/server.mjs"]
