# syntax=docker/dockerfile:1
# Image production: build React, lalu jalankan Express yang sekaligus menyajikan hasil build.

ARG NODE_VERSION=22-alpine

# 1) Semua dependency (termasuk dev) untuk build client
FROM node:${NODE_VERSION} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci

# 2) Build client React (Vite) → client/dist
FROM deps AS build
COPY client client
RUN npm run build --workspace client

# 3) Dependency production untuk server saja
FROM node:${NODE_VERSION} AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --omit=dev --workspace server && npm cache clean --force

# 4) Runtime kecil, berjalan sebagai user non-root
FROM node:${NODE_VERSION} AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    CLIENT_DIST=/app/client/dist \
    DATA_FILE=/app/data/ucapan.json
WORKDIR /app
COPY --from=prod-deps /app/node_modules ./node_modules
COPY package.json ./
COPY server/package.json server/
COPY server/src server/src
COPY --from=build /app/client/dist client/dist
RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 3000
VOLUME ["/app/data"]
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health > /dev/null || exit 1
CMD ["node", "server/src/index.js"]
