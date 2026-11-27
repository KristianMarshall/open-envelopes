# The Docker-only install (README.md, "Quick start"): the scripts and the
# compose file in an image with the Docker CLI and Compose, run with the
# host's Docker socket and the install's folder mounted at /budget. Built
# from the repository's root by .github/workflows/images.yml.
FROM docker:29-cli

# qrencode prints the registration link as a QR code (scripts/tailscale.sh)
RUN apk add --no-cache bash openssl libqrencode-tools

COPY docker-compose-localDb.yml .env.example /opt/envelope-budget/
COPY scripts/setup.sh scripts/start.sh scripts/tailscale.sh /opt/envelope-budget/scripts/
COPY setup/entrypoint.sh /opt/envelope-budget/

WORKDIR /budget
ENTRYPOINT ["/opt/envelope-budget/entrypoint.sh"]
