#!/usr/bin/env bash
set -euo pipefail
# CI only, localhost and disposable fixture database. No remote connection strings.
export PGHOST=127.0.0.1 PGDATABASE=club_test
unset PGSERVICE
cat tests/phase2-fixture.sql
sed "s/= null::text/= 'admin@example.org'/" database/schema.sql
cat database/ShuttlerHub-player-ids.sql
sed 's/REPLACE_WITH_ADMIN_USER_UUID/11111111-1111-4111-8111-111111111111/' database/phase1-security.sql
cat database/phase2-security.sql tests/phase2-check.sql
