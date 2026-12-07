# 云托管（CloudBase Run）用的镜像。
#
# 两阶段：构建阶段只需要 devDependencies 里的 tsc，运行阶段只带 dist 与生产依赖。
# 不要把 .env 复制进镜像：密钥一律由云托管的服务设置 / --env-params 注入。
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
# 前端构建产物：部署前由 npm run build + 拷贝生成，缺失时 server 会自动跳过静态托管
COPY public ./public
EXPOSE 8080
CMD ["node", "dist/server.js"]
