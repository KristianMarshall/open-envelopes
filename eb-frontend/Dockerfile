FROM node:24-bookworm AS build

# Prepare app directory and install dependencies
WORKDIR /app
COPY package.json yarn.lock .yarnrc.yml ./
RUN corepack enable && yarn install --immutable

# Copy the rest of the source and produce the production build
COPY . .
ARG VITE_APP_BACKEND_URL=""
ARG VITE_APP_BACKEND_PORT=""
ARG VITE_APP_BACKEND_KEY=""
ENV VITE_APP_BACKEND_URL=${VITE_APP_BACKEND_URL}
ENV VITE_APP_BACKEND_PORT=${VITE_APP_BACKEND_PORT}
ENV VITE_APP_BACKEND_KEY=${VITE_APP_BACKEND_KEY}
# "premium" or "community"; empty means premium. The license key is only used
# by premium builds, and ends up in the bundle like any other VITE_ variable.
ARG VITE_MUI_X_PLAN=""
ARG VITE_MUI_LICENSE_KEY=""
ENV VITE_MUI_X_PLAN=${VITE_MUI_X_PLAN}
ENV VITE_MUI_LICENSE_KEY=${VITE_MUI_LICENSE_KEY}
RUN yarn build

FROM nginx:1.30-alpine

RUN apk add --no-cache dumb-init

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/templates/default.conf.template

EXPOSE 80

ENTRYPOINT ["dumb-init", "--", "/docker-entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]