# The hosted households' admin page (docs/ops/hosting-households.md, "The admin
# page"): scripts/householdsAdmin.mjs, which needs only Node. Built by Portainer
# from the repository's root, with docker-compose-households-admin.yml.
FROM node:24-alpine

WORKDIR /app
COPY scripts/householdsAdmin.mjs scripts/households.mjs scripts/watch.mjs scripts/
COPY households-admin/page.html households-admin/

CMD ["node", "scripts/householdsAdmin.mjs"]
