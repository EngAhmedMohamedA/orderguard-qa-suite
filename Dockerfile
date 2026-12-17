FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
COPY db ./db
COPY public ./public
EXPOSE 3000
USER node
HEALTHCHECK --interval=5s --timeout=3s --start-period=10s --retries=12 CMD wget -qO- "http://127.0.0.1:3000/health" > /dev/null || exit 1
CMD ["node", "src/server.js"]
