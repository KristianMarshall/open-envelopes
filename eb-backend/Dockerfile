FROM node:24-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends dumb-init

# Create app directory
WORKDIR /app

# Bundle app source
COPY . .

#enable newer yarn version
RUN corepack enable

RUN yarn install

# node itself, not `yarn start` (nodemon): when the backend exits (after a
# restore, or a failed start) the container must end, so that Docker's
# `restart: unless-stopped` starts it again; nodemon would stay running and
# wait for a file change that never comes in an image
# (test/dockerfile.test.js, which also checks that the compose files don't
# override it)
CMD [ "dumb-init", "node", "index.js" ]
