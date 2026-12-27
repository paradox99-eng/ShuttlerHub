// Read the public HTML and its static assets only. Never run downloaded scripts.
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const origin = "https://shuttlerhub.vercel.app";

export async function checkSite(request = fetch) {
  async function read(path, type) {
    const res = await request(origin + path, {
      redirect:"error", signal:AbortSignal.timeout(15000)
    });
    if (res.status !== 200 || !res.headers.get("content-type")?.includes(type))
      throw Error("Invalid response for " + path + " (" + res.status + ")");
    return res.text();
  }
  const html = await read("/", "text/html");
  if (!html.includes('id="featured"') || !html.includes('id="accountOpen"'))
    throw Error("Scoreboard markup missing");
  const scripts = [...html.matchAll(/<script[^>]+src="(\/assets\/[a-f0-9]{16}\/(app|supabase)\.js)"/g)];
  if (new Set(scripts.map(m=>m[2])).size !== 2) throw Error("Missing app or SDK");
  await Promise.all(scripts.map(async ([,path]) => {
    if (!(await read(path, "javascript")).trim()) throw Error("Empty script " + path);
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (let attempt=1; attempt<=3; attempt++) {
    try {
      await checkSite();
      console.log("Homepage, app and SDK available.");
      break;
    } catch (error) {
      if (attempt === 3) throw error;
      console.warn("Check failed. Retrying in 15 seconds.");
      await wait(15000);
    }
  }
}
