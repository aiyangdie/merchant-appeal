FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:22-alpine
RUN apk add --no-cache tini
WORKDIR /app
COPY --from=build --chown=node:node /app/ ./
ENV NODE_ENV=production
USER node
EXPOSE 3001
ENTRYPOINT ["tini", "--", "node", "server/index.js"]
