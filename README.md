# ShuttlerHub

A mobile badminton scoreboard in HTML, CSS and JavaScript. Spectators see published matches, results, knockout cups and rankings. Supabase email OTP and database policies restrict management to admins.

## Club update

Before deploying this build on the existing ShuttlerHub project, run only
`database/ShuttlerHub-match-details.sql` in Supabase SQL Editor. It adds optional
date and venue columns to matches and tournaments. Existing policies stay in
place. The other SQL files document earlier upgrades and are not a bootstrap
schema. No migration is required for the mock tests.

- Enter a date and optional venue in Create or Cups. New cup fixtures inherit
  the cup values. Older results use their creation date in India time if no
  match date is recorded. Missing venues display “Venue not set”.
- Rematch is available to admins on finished cards. Confirmation creates a
  standalone 0–0 match with the same teams, best-of, visibility, venue and
  opening lineup. It uses today's club date and leaves the original untouched.
- Select a player name in Rankings or Top players for up to five recent public
  finishes. Results are ordered by match date, then creation time. A name change
  also changes that player's profile link. Select a result to open its score.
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

Use Node 22 or later. Run `npm ci`, `npm test`, then `npm run build`. Serve the built directory with `python -m http.server 8000 --directory dist`. The built app uses the live backend. Avoid changing real scores during testing.

## Browser checks

Install Python Playwright and Chromium with `python -m pip install playwright` and `python -m playwright install chromium`. After building, run `python tests/browser.py` and `python tests/club-browser.py` from the repository root. This intercepts the client script with an in-memory test double, so no email or match data reaches Supabase. Optionally set CHROMIUM_PATH to use an installed Chromium binary.

## Deployment

Vercel runs the scoring tests and publishes only dist. The service worker provides an offline message. Scoring requires connectivity. Interval timers are stored on the admin's device. Updates use Supabase Realtime with a 15-second polling fallback. Admins can choose the opening server and doubles receiver before scoring.

## Motion

Run `python tests/motion.py` after building to check the 3D scenes and animated 2D fallback. The test uses Playwright with software WebGL and the same mock data. The homepage cycles through Shuttle, Smash and Court automatically every 10 seconds while visible. Drag to rotate. The system reduced-motion preference limits decorative transitions and uses the lighter 2D rotation. Data saver, missing WebGL 2 and graphics context loss use animated 2D scenes. The app renders one visible scene at a time and keeps the scoring logic independent of the renderer.
