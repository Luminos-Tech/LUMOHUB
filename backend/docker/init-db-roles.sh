#!/bin/sh
set -eu

MIGRATOR_PASS="${LUMO_MIGRATOR_PASSWORD:-lumo_migrator_dev_change_me}"
APP_PASS="${LUMO_APP_PASSWORD:-lumo_app_dev_change_me}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v migrator_pass="$MIGRATOR_PASS" -v app_pass="$APP_PASS" <<-EOSQL
SELECT NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lumo_migrator') AS create_mig \gset
\if :create_mig
  CREATE ROLE lumo_migrator LOGIN PASSWORD :'migrator_pass' NOSUPERUSER NOCREATEDB NOCREATEROLE;
\endif

SELECT NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lumo_app') AS create_app \gset
\if :create_app
  CREATE ROLE lumo_app LOGIN PASSWORD :'app_pass' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
\endif

GRANT ALL ON DATABASE "${POSTGRES_DB}" TO lumo_migrator;
ALTER SCHEMA public OWNER TO lumo_migrator;
EOSQL
