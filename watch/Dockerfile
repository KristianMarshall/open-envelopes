# The hosted households' watch (docs/ops/hosting-households.md, "The down
# alert"): scripts/watch.mjs, which needs only Node. Built by Portainer from
# the repository's root, as part of docker-compose-households-db.yml.
FROM node:24-alpine

COPY scripts/watch.mjs /watch.mjs

CMD ["node", "/watch.mjs"]
