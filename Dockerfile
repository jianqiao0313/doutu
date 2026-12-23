FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app
COPY src/ src/
COPY tests/ tests/
RUN node tests/gif.mjs && node src/build.mjs

FROM nginx:stable-alpine
LABEL org.opencontainers.image.source="https://github.com/jianqiao0313/doutu" \
      org.opencontainers.image.title="斗图工坊"
COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/web/ /usr/share/nginx/html/
COPY 素材来源.md /usr/share/doc/doutu/sources.md
USER 101:101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
ENTRYPOINT ["nginx","-g","daemon off;"]
