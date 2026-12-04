FROM node:22-alpine

WORKDIR /app

# Instala dependências
COPY package*.json ./
RUN npm ci

# Copia o código e o schema do Prisma
COPY . .

# Gera o Prisma Client e compila o projeto NestJS
RUN npx prisma generate
RUN npm run build

# Porta padrão do MS Financeiro na arquitetura do PropTech
ENV PORT=7523
EXPOSE 7523

# Verifica a saúde da API e do banco via rota /api/health
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:${PORT:-7523}/api/health || exit 1

CMD ["npm", "run", "start:prod"]
