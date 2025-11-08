FROM node:20-bullseye AS build

# Prepare app directory and install dependencies
WORKDIR /app
COPY package.json yarn.lock .yarnrc.yml .yarn ./
RUN corepack enable && yarn install --frozen-lockfile

# Copy the rest of the source and produce the production build
COPY . .
RUN yarn build

FROM nginx:1.27-alpine

RUN apk add --no-cache dumb-init

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

ENTRYPOINT ["dumb-init", "--"]
CMD ["nginx", "-g", "daemon off;"]