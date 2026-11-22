# ==========================================================
# FoodExpress API - Imagen de producción (multi-stage)
# ==========================================================

# ---- Etapa 1: instalar solo dependencias de producción ----
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

# ---- Etapa 2: imagen final mínima ----
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

# Copiar dependencias ya instaladas y el código de la aplicación
COPY --from=deps /app/node_modules ./node_modules
COPY package*.json ./
COPY index.js ./
COPY app ./app

# Ejecutar como usuario sin privilegios
USER node

EXPOSE 3000

CMD ["node", "index.js"]
