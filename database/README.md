# ShuttlerHub database

Use `check-access.sql` to review an existing Supabase project. It reads metadata only.

For an empty Supabase project, run `schema.sql` once as postgres. It includes the tables, score validation, indexes, permissions, row-level policies and the matches Realtime subscription. Keep the private schema outside the Data API. The older `score-validation.sql` is already included in this snapshot. Do not apply it again.

## Admin identity

The repository omits the production email. In a private copy of the SQL, replace the single comparison value `null::text` in `private.is_admin()` with a quoted lowercase email for the designated Supabase Auth user. Leaving it unchanged grants no app administrators. The user must already exist and have a confirmed email to sign in through the app. Never commit the configured file.

## Expected app access

| Table | Anonymous | Signed-in non-admin | Confirmed admin |
| --- | --- | --- | --- |
| players | No access | No rows | Read, insert, update, delete |
| matches | Published only | Published only | Read, insert, update, delete |
| tournaments | Published only | Published only | Read, insert, update |

Published matches and brackets include participant names. The roster itself stays private. The five policies restrict writes through both existing-row and new-row checks. The tournament grant excludes deletion, including for app admins. Keep privileged database and service credentials out of browser code.
