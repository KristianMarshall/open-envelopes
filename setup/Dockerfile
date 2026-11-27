# The Docker-only install (README.md, "Quick start"): the scripts and the
# compose file in an image with the Docker CLI and Compose, run with the
# host's Docker socket and the install's folder mounted at /budget. Built
# from the repository's root by .github/workflows/images.yml.
FROM docker:29-cli

# tzdata: the updater's night hours are in the household's time zone
RUN apk add --no-cache bash openssl tzdata

COPY docker-compose-localDb.yml .env.example /opt/envelope-budget/
COPY scripts/*.sh /opt/envelope-budget/scripts/
COPY setup/entrypoint.sh /opt/envelope-budget/

WORKDIR /budget
ENTRYPOINT ["/opt/envelope-budget/entrypoint.sh"]
