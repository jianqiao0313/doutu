FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app
COPY src/ src/
COPY tests/ tests/
COPY server.mjs .
RUN node tests/gif.mjs && node tests/ranking.mjs && node src/build.mjs && node tests/server.mjs

FROM node:24-alpine
LABEL org.opencontainers.image.source="https://github.com/jianqiao0313/doutu" \
      org.opencontainers.image.title="斗图工坊"
WORKDIR /app
COPY --from=build /app/web/ web/
COPY --from=build /app/src/catalog.json /app/src/gallery.mjs /app/src/motion.js src/
COPY --from=build /app/server.mjs .
COPY 素材来源.md /usr/share/doc/doutu/sources.md
RUN mkdir /data && chown node:node /data
VOLUME ["/data"]
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
CMD ["node", "server.mjs"]
