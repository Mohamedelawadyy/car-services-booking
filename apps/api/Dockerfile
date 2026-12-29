FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# docker build --target migrate: updates the database, then stops. Run it before
# each new version of the server.
FROM build AS migrate
CMD ["npm", "run", "db:migrate"]

FROM node:22-slim AS server
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY assets ./assets
RUN mkdir /files && chown node:node /files
ENV FILES_DIR=/files
VOLUME /files
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
