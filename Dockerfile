# syntax=docker/dockerfile:1
FROM node:20-alpine AS build
RUN apk add --no-cache git
ARG UPSTREAM_REPO=https://github.com/shielyule/mystic-tarot.git
ARG UPSTREAM_REF=main
WORKDIR /app
RUN git clone --depth 1 --branch "${UPSTREAM_REF}" "${UPSTREAM_REPO}" . && rm -rf .git
RUN npm ci
COPY patches/storage-persist.ts server/storage-persist.ts
RUN sed -i '1i import { withPersistence } from "./storage-persist";' server/storage.ts \
 && sed -Ei 's|^export const storage = new MemStorage\(\);?|export const storage = withPersistence(new MemStorage());|' server/storage.ts \
 && test "$(grep -c withPersistence server/storage.ts)" = "2"
RUN npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=5000
COPY --from=build /app /app
RUN mkdir -p uploads data && chown -R node:node /app
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
  CMD wget -qO- http://127.0.0.1:5000/api/decks >/dev/null || exit 1
CMD ["npm","start"]
