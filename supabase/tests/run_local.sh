#!/usr/bin/env bash
# Roda migrações + testes num Postgres local descartável.
# Uso: PGHOST=/tmp PGPORT=5433 PGUSER=postgres ./supabase/tests/run_local.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${TEST_DB:-blyse_test}
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists $DB" -c "create database $DB"
$P -d "$DB" -f supabase/tests/00_local_supabase_stub.sql
for f in supabase/migrations/*.sql; do
  echo "→ $f"
  $P -d "$DB" -f "$f"
done
for t in supabase/tests/1*.sql; do
  echo "→ $t"
  $P -d "$DB" -f "$t"
done
