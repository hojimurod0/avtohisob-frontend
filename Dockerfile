# 1-bosqich: saytni yig'ish
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# 2-bosqich: nginx bilan berish (/api backendga uzatiladi)
FROM nginx:1.27-alpine
ENV BACKEND_URL=http://45.151.122.12:4000
# nginx rasmiy obrazi templates/*.template dagi ${O'ZGARUVCHI} larni ishga tushishda almashtiradi
ENV NGINX_ENVSUBST_FILTER=BACKEND_URL
COPY deploy/nginx.docker.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
