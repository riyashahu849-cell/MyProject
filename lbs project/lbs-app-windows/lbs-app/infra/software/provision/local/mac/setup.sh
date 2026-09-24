#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../../../.." && pwd)"
cd "$ROOT"

need_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    if ! command -v brew >/dev/null 2>&1; then
      echo "$1 is missing. Install Homebrew from https://brew.sh, then run this script again."
      exit 1
    fi
    brew install "$2"
  fi
}

need_command node node
need_command npm node

node scripts/create-local-env.js
npm install
[ -f .env ] && set -a && . ./.env && set +a
DATABASE_TYPE="${DATABASE_TYPE:-mysql}"

if [ "$DATABASE_TYPE" = "mysql" ]; then
  need_command mysql mysql
  if command -v brew >/dev/null 2>&1 && ! mysqladmin ping -h 127.0.0.1 --silent >/dev/null 2>&1; then
    brew services start mysql
  fi
  if ! mysqladmin ping -h 127.0.0.1 --silent >/dev/null 2>&1; then
    echo "MySQL is installed but not reachable on 127.0.0.1:3306. Start it, then rerun this script."
    exit 1
  fi
  if ! mysql -u root -e "select 1" >/dev/null 2>&1; then
    read -r -s -p "MySQL root password (used only for this setup run): " MYSQL_ROOT_PASSWORD
    echo
    export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
  fi
  mysql -u root <<'SQL'
create database if not exists lbs_app;
create user if not exists 'lbs_app'@'localhost' identified by 'lbs_local_dev';
create user if not exists 'lbs_app'@'127.0.0.1' identified by 'lbs_local_dev';
alter user 'lbs_app'@'localhost' identified by 'lbs_local_dev';
alter user 'lbs_app'@'127.0.0.1' identified by 'lbs_local_dev';
grant all privileges on lbs_app.* to 'lbs_app'@'localhost';
grant all privileges on lbs_app.* to 'lbs_app'@'127.0.0.1';
flush privileges;
SQL
  unset MYSQL_PWD MYSQL_ROOT_PASSWORD
elif [ "$DATABASE_TYPE" = "postgresql" ]; then
  need_command psql postgresql@14
  if command -v brew >/dev/null 2>&1 && ! pg_isready -h 127.0.0.1 >/dev/null 2>&1; then
    brew services start postgresql@14
  fi
  if pg_isready -h 127.0.0.1 >/dev/null 2>&1; then
    if ! psql postgres -tAc "select 1 from pg_roles where rolname='lbs_app'" | grep -q 1; then
      psql postgres -c "create role lbs_app login password 'lbs_local_dev'"
    fi
    if ! psql postgres -tAc "select 1 from pg_database where datname='lbs_app'" | grep -q 1; then
      psql postgres -c "create database lbs_app owner lbs_app"
    fi
  else
    echo "PostgreSQL is installed but not reachable on 127.0.0.1:5432. Start it, then rerun this script."
    exit 1
  fi
else
  echo "DATABASE_TYPE must be mysql or postgresql; received $DATABASE_TYPE."
  exit 1
fi

if [ -f backend/db/migration-runner/run-migrations.js ]; then
  npm run db:migrate
  npm run db:seed
fi

npm run verify
echo "Setup complete for $DATABASE_TYPE. Run ./infra/software/runtime/local/mac/start.sh"
