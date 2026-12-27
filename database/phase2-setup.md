# ShuttlerHub security panel

## Activate after review

1. Keep a current independent database backup. Confirm Phase 1 is installed and you can still sign in with your authenticator. Use the screenshots or local mocks for review. Vercel previews connect to the production project.
2. Review [phase2-security.sql](phase2-security.sql). In a quiet period run that complete file once in the [Supabase SQL Editor](https://supabase.com/dashboard/project/frycdpwdfdmyqxjoxamf/sql/new). It adds three audit triggers, a private event table and guarded functions. It leaves existing results in place. If it fails, stop and check the error. Never run the test fixtures or schema.sql on the club database.
3. After the approved frontend is deployed, sign in and open **Security** in the footer. Check your session. The alert checks for other sessions once a minute while the signed-in page is visible and the panel is closed. Use Refresh inside the panel. Browser labels are estimates. A second browser on your laptop can also trigger the alert. There are no email alerts or failed-login notifications.
4. If you see an unfamiliar session, choose **Sign out other sessions** from a trusted device. Secure your email and review MFA and Supabase Auth logs. Existing access tokens can survive until expiry. Phase 1 checks session presence separately for admin operations.
5. Activity starts when the SQL runs. It stores names, record IDs, action, actor and time for player, cup and match changes. Only the latest 50 appear in the panel. Older events remain in the database. Monitor storage as scoring generates events.

## Manual recovery

Download a JSON backup after each club session. Keep dated copies in encrypted private storage, never in GitHub. Backups include archived and unpublished club records. They exclude audit history, schema, Auth users, MFA settings and secrets. Keep separate database backups and account recovery access.

Use only a trusted export in a separately provisioned empty club with the same schema, policies and verified admin setup. Select **Recover an empty club**, check counts and date and confirm. Published matches become visible. Recovery needs at least one player. All three target tables must be empty, even of archived records. A failed insert rolls back the batch. Never empty production to try recovery.

## GitHub owner settings

1. In [Code security](https://github.com/paradox99-eng/ShuttlerHub/settings/security_analysis), check the dependency graph, Dependabot alerts and Dependabot security updates. Enable any that are off. Weekly version update proposals are configured separately in .github/dependabot.yml after merge.
2. Wait for both **test** and **database** to pass in [Actions](https://github.com/paradox99-eng/ShuttlerHub/actions). If either is missing, resolve it before making checks mandatory.
3. In [Rulesets](https://github.com/paradox99-eng/ShuttlerHub/settings/rules), create an active branch ruleset for main. Block deletion and force pushes. Require a pull request, with zero required approvals for a solo maintainer. Require status checks **test** and **database** from GitHub Actions. Review any existing rules before saving. Keep stricter existing protections.

## Local verification

Run npm ci --ignore-scripts, npm audit, npm test and npm run build. With Playwright and Chromium installed run python tests/security.py and python tests/account.py. The database job in .github/workflows/test.yml uses a fresh PostgreSQL service and simulated Supabase roles. It requires no production credentials.
