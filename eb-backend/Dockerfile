FROM node:22-bullseye

RUN apt-get update && apt-get install -y --no-install-recommends dumb-init

# Create app directory
WORKDIR /app

# Bundle app source
COPY . .

#enable newer yarn version
RUN corepack enable

RUN yarn install

CMD [ "dumb-init", "yarn", "start" ]