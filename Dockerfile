# Node 22 puro (node:http + node:sqlite), sem dependências npm.
# Runtime = Alpine simples + o binário do node copiado da imagem oficial.

ARG NODE_VERSION=22
# Precisa ser igual ao Alpine de node:${NODE_VERSION}-alpine:
#   docker run --rm node:22-alpine cat /etc/alpine-release
ARG ALPINE_VERSION=3.24

FROM node:${NODE_VERSION}-alpine${ALPINE_VERSION} AS node

FROM alpine:${ALPINE_VERSION}

# tini repassa o SIGTERM ao node (node como PID 1 ignora: 10 s para parar).
RUN apk add --no-cache libstdc++ tini \
 && addgroup -g 1000 node && adduser -u 1000 -G node -s /bin/sh -D node
COPY --from=node /usr/local/bin/node /usr/local/bin/node

ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data
WORKDIR /app

COPY package.json server.js db.js lib.js render.js logosvg.js seed.js ./
COPY public ./public

# Dono "node": o volume nomeado herda a permissão na primeira montagem.
RUN mkdir -p /data && chown node:node /data
VOLUME /data

USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/sbin/tini", "--"]
# Semeia conteúdo/config (idempotente) e sobe o servidor. Em produção as contas
# demo ficam desativadas (ver seed.js); o dono vem de SUPERADMIN_EMAIL/SENHA.
CMD ["sh", "-c", "node seed.js && exec node server.js"]
