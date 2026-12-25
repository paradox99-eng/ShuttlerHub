# ShuttlerHub

A mobile badminton scoreboard in HTML, CSS and JavaScript. Spectators see published matches, results, knockout cups and rankings. Supabase email OTP and database policies restrict management to admins.

## Local setup

Use Node 22 or later. Run `npm ci`, `npm test`, then `npm run build`. Serve the built directory with `python -m http.server 8000 --directory dist`. The built app uses the live backend. Avoid changing real scores during testing.

## Browser checks

Install Python Playwright and Chromium with `python -m pip install playwright` and `python -m playwright install chromium`. After building, run `python tests/browser.py` from the repository root. This intercepts the client script with an in-memory test double, so no email or match data reaches Supabase. Optionally set CHROMIUM_PATH to use an installed Chromium binary.

## Deployment

Vercel runs the scoring tests and publishes only dist. The service worker provides an offline message. Scoring requires connectivity. Interval timers are stored on the admin's device. Updates use Supabase Realtime with a 15-second polling fallback. Opening serve is unknown until a point is recorded.

## Motion

Run `python tests/motion.py` after building to check the 3D scenes and animated 2D fallback. The test uses Playwright with software WebGL and the same mock data. The homepage cycles through Shuttle, Smash and Court automatically every 10 seconds while visible. Drag to rotate. The system reduced-motion preference limits decorative transitions and uses the lighter 2D rotation. Data saver, missing WebGL 2 and graphics context loss use animated 2D scenes. The app renders one visible scene at a time and keeps the scoring logic independent of the renderer.
