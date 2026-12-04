# NewHere frontend — build the SPA (react-router, ssr:false → build/client) then serve it
# statically with nginx. VITE_* are baked at build (browser env), so the API/GoTrue base URLs
# are passed as build args per environment (ADR-056).
FROM node:20-alpine AS build
WORKDIR /app
# Pin pnpm 9 (the repo's lockfileVersion 9.0); corepack's latest (11.x) breaks on this node.
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG VITE_API_BASE
ARG VITE_GOTRUE_URL
ARG VITE_API_VERSION=1
ARG VITE_GOOGLE_AUTH_ENABLED=false
ENV VITE_API_BASE=$VITE_API_BASE \
    VITE_GOTRUE_URL=$VITE_GOTRUE_URL \
    VITE_API_VERSION=$VITE_API_VERSION \
    VITE_GOOGLE_AUTH_ENABLED=$VITE_GOOGLE_AUTH_ENABLED
RUN pnpm build

FROM nginx:1.27-alpine
COPY --from=build /app/build/client /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
