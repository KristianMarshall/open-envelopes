# The backup service (docs/plans/backups-and-auto-updates.md): MariaDB's
# image, for mariadb-dump and the client, with scripts/backup.sh. Built from
# the repository's root, by .github/workflows/images.yml and by Compose in a
# Git checkout or Portainer.
FROM mariadb:12.0.2

COPY scripts/backup.sh /usr/local/bin/backup.sh

ENTRYPOINT ["backup.sh"]
CMD ["loop"]
