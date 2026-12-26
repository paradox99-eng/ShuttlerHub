# ShuttlerHub database review

## Existing project

The Step 1 build and schema are a coordinated upgrade. Keep the existing website
on its current version while reviewing. The scripts here do not run during a
build or a deploy.

1. Review a backup and verify the admin account can sign in. Run
   `check-access.sql` in SQL Editor. All three public tables should have RLS.
   Compare the policies with `schema.sql`. Check for unexpected additional policies.
2. Run `preflight.sql` on the existing schema. It is read only. Resolve any
   missing players, spelling mismatches or duplicate slots before migrating.
   Verify identity against club records. A historical name reused by a different
   person cannot be disambiguated automatically. Do not import an unknown
   person or merge names just to make a check pass.
3. When ready for the coordinated switch, stop scoring, close old admin tabs
   and back up. Run **only** `ShuttlerHub-player-ids.sql` once as the database
   owner in SQL Editor. It takes exclusive locks, waits at most five seconds
   per lock, and migrates existing data in a single transaction. If there is an
   error, roll back the transaction and resolve the cause before retrying.
4. Repeat `check-access.sql`, verify match counts and team/seed order privately,
   then release the matching client and reload all scoring devices. Old clients
   cannot create new rows using names. Before reopening scoring, a rollback
   requires restoring both the saved database backup and matching old client.

## Empty Supabase project only

`schema.sql` is the pre-ID baseline including policies, legacy columns and
triggers. For a separate empty project with the standard Supabase roles, auth
schema and publication, set the admin placeholder in a private copy, apply
the baseline once, then apply the ID migration above. The checked-in placeholder
denies admin access. Never run the baseline or the older individual upgrades
against the existing club project. No real admin email is in the baseline.

## Access and identity

- Visitors and signed-in non-admins see published rows. A public fixture also
  needs a published parent. Players are private to admins. Membership is checked
  against a confirmed account by the existing private function.
- `team_a_ids`, `team_b_ids` and `entrant_ids` are ordered roster UUID arrays.
  Indexed positions preserve doubles order, serving slots and seed order.
  Display labels are derived by triggers from IDs. Publishing a match or cup
  exposes participating players' IDs and names, never the whole roster.
- Player IDs cannot change. App roles cannot hard-delete players, matches or
  cups. Archiving a standalone match also unpublishes it and removes it from
  the active list. Archives remain in the database for admins. Cup matches
  cannot be archived separately. The normal admin UI for player archival and
  other editing is a later step.
- The migration adds no new exposed tables, admin accounts or extensions.
  The browser uses a publishable key. Do not put privileged keys in the client.
