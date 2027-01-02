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
COPY --from=build /app/server.js /app/website.js /app/render-public-home.js ./
COPY --from=build /app/templates ./templates
COPY --from=build /app/public ./public
COPY --from=build /app/scripts ./scripts
RUN mkdir -p /data && chown node:node /data && chmod 700 /data
RUN npm ci --legacy-peer-deps --omit=dev
ENV NODE_ENV=production
ENV PORT=38275
# Compatibilidad con los volúmenes desplegados. Las altas nuevas definen DB_PATH en EasyPanel.
ENV DB_PATH=/data/bjbeauty.sqlite
VOLUME ["/data"]
USER node
EXPOSE 38275
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:'+(process.env.PORT||38275)+'/api/health',{signal:AbortSignal.timeout(3000)}).then(async r=>{if(!r.ok||(await r.json()).status!=='OK')process.exit(1)}).catch(()=>process.exit(1))"]
CMD ["node", "server.js"]
