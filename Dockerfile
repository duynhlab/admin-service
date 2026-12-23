# ===================================
# Stage 1: Build the SPA with Node
# ===================================
# Node 26 here, in CI (check.yml/build.yml) and in .nvmrc/engines: one line,
# so the released image is built on the runtime CI tests. Both base images are
# pinned by tag and digest so a Dependabot bump changes the FROM text, which
# also invalidates the registry-cached apk upgrade layers below.
# --platform pins the builder to the BUILD host. The vite output in dist/ is
# architecture-independent, so a multi-arch build only pays for the runtime
# stage instead of running npm ci + vite under emulation.
FROM --platform=$BUILDPLATFORM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS builder
RUN apk add --no-cache --upgrade zlib libcrypto3 libssl3 nghttp2-libs

# Build-time configuration (same conditional-bake pattern as the customer
# SPA's Dockerfile): leave an ARG UNSET and the in-code default applies
# (local-stack dev values — see src/lib/auth.ts and src/lib/api.ts).
#   API_BASE_URL        unset -> http://localhost:8080 (local edge)
#   KEYCLOAK_URL        unset -> http://localhost:8081
#   KEYCLOAK_REALM      unset -> the realm src/lib/auth.ts defaults to
#   KEYCLOAK_CLIENT_ID  unset -> admin-portal
ARG API_BASE_URL
ARG KEYCLOAK_URL
ARG KEYCLOAK_REALM
ARG KEYCLOAK_CLIENT_ID

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Bake each VITE_* var only when its build-arg was provided: a blanket ENV
# would turn "no arg" into an explicit empty string and shadow the in-code
# defaults (the exact trap the customer SPA hit at login).
RUN if [ -n "${API_BASE_URL+x}" ]; then export VITE_API_BASE_URL="$API_BASE_URL"; fi \
    && if [ -n "${KEYCLOAK_URL+x}" ]; then export VITE_KEYCLOAK_URL="$KEYCLOAK_URL"; fi \
    && if [ -n "${KEYCLOAK_REALM+x}" ]; then export VITE_KEYCLOAK_REALM="$KEYCLOAK_REALM"; fi \
    && if [ -n "${KEYCLOAK_CLIENT_ID+x}" ]; then export VITE_KEYCLOAK_CLIENT_ID="$KEYCLOAK_CLIENT_ID"; fi \
    && npm run build

RUN ls -la /app/dist

# ===================================
# Stage 2: Serve with nginx
# ===================================
FROM nginx:1.31.11-alpine@sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8
# Upgrade all OS packages to clear known Alpine CVEs in the runtime image
# (this is the image Trivy scans). CI builds from a registry layer cache, which
# reuses this layer until the instruction text changes, so a newly fixed CVE is
# named here: pcre2 10.49-r0 fixes CVE-2026-103111; busybox 1.37.0-r35 fixes
# CVE-2026-38754 and CVE-2026-124747 (busybox, busybox-binsh, ssl_client).
RUN apk -U --no-cache upgrade \
    && apk add --no-cache --upgrade pcre2 busybox busybox-binsh ssl_client

RUN rm -rf /usr/share/nginx/html/*
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
