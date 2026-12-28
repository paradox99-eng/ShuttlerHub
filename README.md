# ShuttlerHub

A mobile badminton scoreboard in HTML, CSS and JavaScript. Spectators see published matches, results, knockout cups and rankings. Supabase email OTP and database policies restrict management to admins.

## Step 1 · Security and data

**Read [database/README.md](database/README.md) before deployment.** This client
requires the player-ID migration. Never run the baseline schema on an existing
project. No live credentials, SQL or migration are needed for mock testing.

- `data.js` pages by primary key, with at most 250 records per request. It
  handles smaller server limits and discards outdated loads. The browser
  retrieves all visible history on refresh and sorts it by creation time.
- `standings.js` groups public wins and opponents by ID. `history.js` searches
  the whole result set and renders cards in batches of 24. `cups.js` advances
  player IDs. The court order of doubles partners is preserved.
- Standalone deletion now archives instead of erasing the record. Archived
  matches no longer appear in rankings, results or shared links.

## Club features

- Enter a date and optional venue in Create or Cups. New cup fixtures inherit
  the cup values. Older results use their creation date in India time if no
  match date is recorded. Missing venues display “Venue not set”.
- Rematch is available to admins on finished cards. Confirmation creates a
  standalone 0–0 match with the same teams, best-of, visibility, venue and
  opening lineup. It uses today's club date and leaves the original untouched.
- Select a player name in Rankings or Top players for up to five recent public
  finishes. Results are ordered by match date, then creation time. New profile links use stable IDs.
  Old name links resolve while the name still uniquely identifies a player. Select a result to open its score.
- Rankings offers All time and This week. Weeks run Monday through Sunday in
  Asia/Kolkata. Public wins rank first, then win rate and player name. Both
  doubles partners receive credit. The homepage keeps all-time standings.
- Open Result image on a public completed match for a 1080 × 1350 PNG.
  Share image uses the device share menu where file sharing is available.
  Otherwise download the PNG and attach it in the desired app.
- Replace the two illustrated placeholders in the club album with your own
  photos when ready. Update the image filenames in index.html and build.mjs
  together and add alternative text describing the actual photographs.

## Local setup

Use Node 22 or later. Run `npm ci`, `npm test`, then `npm run build`. Serve the built directory with `python -m http.server 8000 --directory dist`. The built app normally connects to the live backend. Use the intercepted browser checks below for testing.

## Browser checks

Install Python Playwright and Chromium with `python -m pip install playwright` and `python -m playwright install chromium`. After building, run `python tests/browser.py` and `python tests/club-browser.py` from the repository root. This intercepts the client script with an in-memory test double, so no email or match data reaches Supabase. Optionally set CHROMIUM_PATH to use an installed Chromium binary.

## Deployment

Vercel runs the scoring tests and publishes only dist. The service worker provides an offline message. Scoring requires connectivity. Interval timers are stored on the admin's device. Updates use Supabase Realtime with a 15-second polling fallback. Admins can choose the opening server and doubles receiver before scoring.

## Step 2 · Home

The score strip uses the same match state as the original scoreboard. Scroll
through the rally or use Skip to scores. Animation follows the device reduced-motion preference. The Home rally scrolls for both spectators and signed-in admins. Scoring views stay lightweight.
The Three.js arena waits for the first score or empty state. A canvas fallback
handles data saver, reduced motion at startup, missing WebGL 2 or context loss.
The app uses locally served Inter with its license in Inter-OFL.txt.
No new database changes in Step 2.

Run `python tests/motion.py` after building to check the WebGL rally, score
access, reduced motion, fallback and existing secondary scenes with
mock data. Software WebGL checks are functional tests, not hardware benchmarks.

## Step 3 — Live and Admin

Spectator scoreboards animate new points with a CSS 3D shuttle. Match point
highlights the leading side. Reduced motion suppresses the flight
and confetti. Admin scoring stays lightweight.

Admins can correct a standalone match's title, date and venue. Participants,
scoring rules and cup fixtures stay fixed. Archiving preserves history.
Restored matches stay private until published again. This step uses the
Step 1 schema without additional SQL.

After npm test and npm run build, run `python tests/admin-browser.py` to
check editing and recovery against tests/mock.js.

## Step 4 — Cups, results and rankings

The bracket in honours.js uses the same player IDs and matchState as the
scoreboard. Desktop rounds connect from left to right. Phones stack matches
in round order. Each completed game has its own score. The top three podium
links follow the selected standings period and lead to player history.
No additional SQL or packages are required for this step.

Run npm test and npm run build, then run tests/browser.py, tests/club-browser.py,
tests/admin-browser.py and tests/motion.py with Python and Playwright.

## Security and monitoring

- The admin Security panel checks for other sessions every minute while visible. An unfinished second factor is highlighted. Review unfamiliar sessions and use **Sign out other sessions** if needed. Device labels are estimates. These are in-app notices only.
- Download a backup and confirm it only after finding the saved JSON file. A reminder returns after seven days. The confirmation time is local to this browser. No backup data goes into browser storage. Keep private backups separately.
- Browser health counts uncaught errors, promise rejections and unsuccessful background score refreshes during the current admin session. It discards counts at logout and sends no diagnostics to a third party.
- The availability workflow checks production HTML and the app and SDK files hourly, with two retries. It does not exercise login, Supabase or scoring. Review failed runs under Actions and enable GitHub Actions failure notifications in your account. Schedules can run late.
- CodeQL scans JavaScript on pull requests to main, pushes to main and weekly. Review findings under Security and quality. Neither workflow requires project secrets.
- For a local check run npm ci --ignore-scripts, npm test and npm run build. Run python tests/assets.py with Chromium and Playwright to check both published libraries offline. Other browser suites use tests/mock.js. Never run fixture SQL on a live project.

## Search visibility

The build publishes the homepage, /live/, /tournaments/, /results/ and
/rankings/ as static HTML with canonical URLs and social cards. Keep pages.js,
the footer links and sitemap.xml in sync. The public sections skip the opener.
Match and player links still use fragments. Only public route descriptions
are built into the HTML. Scores come from the existing feed at runtime.
Run python tests/routes.py after building to test with mock data.

For Google Search Console, add the URL-prefix property
`https://shuttlerhub.vercel.app/` and choose HTML tag verification. Set
`GOOGLE_SITE_VERIFICATION` in the production build environment to the public
content value only. Redeploy, verify ownership, and submit `sitemap.xml`.
Keep the token configured after verification. Without a token the build omits
the tag. The token is public, so never use a password or API key here.
