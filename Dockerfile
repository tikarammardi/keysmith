# Dockerfile
# Multi-stage: build -> nginx static serve
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# Version/tag baked into the UI ("which build am I running"). CI passes it as
# --build-arg: the image has no .git (docker-ignored), so git describe cannot
# run in here. Left empty, the build falls back to the package.json version.
ARG APP_VERSION=""
ENV APP_VERSION=${APP_VERSION}
RUN npm run build

# ---- runtime ----
FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
# commit-8: chore: Docker files for containerization
