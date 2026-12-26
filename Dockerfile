# --- Etapa 1: Build ---
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --legacy-peer-deps
COPY . .
RUN npm run build

# --- Runtime ---
FROM node:22-alpine
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=build /app/package*.json ./
COPY --from=build /app/server.js ./server.js
COPY --from=build /app/templates ./templates
COPY --from=build /app/public ./public
RUN mkdir -p /data && chown node:node /data && chmod 700 /data
RUN npm ci --legacy-peer-deps --omit=dev
ENV NODE_ENV=production
ENV PORT=38275
ENV DB_PATH=/data/bjbeauty.sqlite
VOLUME ["/data"]
USER node
EXPOSE 38275
CMD ["node", "server.js"]
