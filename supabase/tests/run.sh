#!/usr/bin/env bash
# Apply the migrations to a throwaway database on a local Postgres 16 and run the
# flow test. Usage: PGHOST=/tmp PGPORT=54329 supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/.."

DB="${CHIPIN_TEST_DB:-chipin_test}"
PSQL=(psql -X -q -v ON_ERROR_STOP=1 -U "${PGUSER:-postgres}")

"${PSQL[@]}" -d postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null
for role in anon authenticated service_role; do
	"${PSQL[@]}" -d postgres -c "drop role if exists $role" >/dev/null 2>&1 || true
done

"${PSQL[@]}" -d "$DB" -f tests/_supabase_stub.sql >/dev/null
for f in migrations/*.sql; do
	echo "applying $(basename "$f")"
	"${PSQL[@]}" -d "$DB" -f "$f" >/dev/null
done
"${PSQL[@]}" -d "$DB" -f tests/flow_test.sql 2>&1 >/dev/null | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /'
"${PSQL[@]}" -d "$DB" -f tests/safety_test.sql 2>&1 >/dev/null | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /'
"${PSQL[@]}" -d "$DB" -f tests/profile_test.sql 2>&1 >/dev/null | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /'
"${PSQL[@]}" -d "$DB" -f tests/gifts_test.sql 2>&1 >/dev/null | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /'
"${PSQL[@]}" -d "$DB" -f tests/team_test.sql 2>&1 >/dev/null | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /'
"${PSQL[@]}" -d "$DB" -f tests/profile_plus_test.sql 2>&1 >/dev/null | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /'
"${PSQL[@]}" -d "$DB" -f tests/reveal_purge_test.sql 2>&1 >/dev/null | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /'
"${PSQL[@]}" -d "$DB" -f tests/admin_trends_test.sql 2>&1 >/dev/null | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  /  /'
bash tests/race_test.sh
