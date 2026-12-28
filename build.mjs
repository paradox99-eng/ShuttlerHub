import { metadata, paths, origin } from "./pages.js";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

await mkdir("dist", { recursive: true });
for (const file of [
  "icon.svg",
  "inter-400.woff", "inter-700.woff", "Inter-OFL.txt",
  "club-court.svg",
  "club-players.svg",
  "manifest.webmanifest",
  "offline.html",
  "robots.txt", "sitemap.xml",
  "sw.js",
  "og-image.png",
  "shuttlerhub-preview.jpg",
]) {
  await copyFile(file, "dist/" + file);
}

// Give scripts a new URL only when their content changes.
async function publishScripts(paths) {
  const hash = createHash("sha256");
  for (const path of paths) hash.update(await readFile(path));
  const directory = "/assets/" + hash.digest("hex").slice(0, 16);
  await mkdir("dist" + directory, { recursive: true });
  for (const path of paths) {
    await copyFile(path, "dist" + directory + "/" + path.split("/").pop());
  }
  return directory;
}

const sdk = "node_modules/@supabase/supabase-js/dist/umd/";
const vendor = await publishScripts([
  sdk + "supabase.js",
]);
const app = await publishScripts([
  "app.js", "pages.js", "seo.js", "security.js", "account.js", "monitor.js",
  "data.js",
  "history.js",
  "standings.js",
  "honours.js",
  "scoring.js",
  "cups.js",
  "club.js",
  "result-image.js",
  "wake.js",
  "motion.js", "point.js",
  "home.js", "rally.js", "stadium.js",
  "arena.js",
  "shuttle-studio.js",
  "lite.js",
  "node_modules/three/build/three.module.js",
  "node_modules/three/build/three.core.js",
  "node_modules/three/LICENSE",
]);

// Ship the complete first screen in one compressed response.
const css =
  (await readFile("style.css", "utf8")) +
  (await readFile("motion.css", "utf8")) +
  (await readFile("home.css", "utf8")) +
  (await readFile("honours.css", "utf8")) +
  (await readFile("account.css", "utf8"));
const shuttle = await readFile("flight.svg", "base64");
const siteKey = process.env.TURNSTILE_SITE_KEY || "";
if (siteKey && !/^[A-Za-z0-9_-]{10,100}$/.test(siteKey)) throw Error("Invalid Turnstile site key");
const verification = process.env.GOOGLE_SITE_VERIFICATION || "";
if (verification && !/^[A-Za-z0-9_-]{10,256}$/.test(verification)) {
  throw Error("GOOGLE_SITE_VERIFICATION must contain just the verification token");
}
const page = (await readFile("index.html", "utf8"))
  .replace("<head>", verification
    ? '<head>\n    <meta name="google-site-verification" content="' + verification + '" />'
    : "<head>")
  .replace('data-sitekey=""', 'data-sitekey="' + siteKey + '"')
  .replace(
    '<link rel="stylesheet" href="style.css" />',
    "<style>" + css + "</style>",
  )
  .replace(
    'src="flight.svg"',
    'src="data:image/svg+xml;base64,' + shuttle + '"',
  )
  .replace('src="/supabase.js"', 'src="' + vendor + '/supabase.js"')
  .replace('src="app.js"', 'src="' + app + '/app.js"')
  .replace("</head>", ["motion", "data", "club", "standings", "seo", "pages"]
    .map(name => '<link rel="modulepreload" href="' + app + '/' + name + '.js" />')
    .join("") + "</head>")
  .replace('href="scoring.js"', 'href="' + app + '/scoring.js"');
// Keep the exact opener, early theme and service worker scripts CSP-safe.
const config = JSON.parse(await readFile("vercel.json", "utf8"));
const policy = config.headers[0].headers.find(h => h.key === "Content-Security-Policy").value;
for (const [, source] of page.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  const digest = createHash("sha256").update(source.replace(/\r\n/g, "\n")).digest("base64");
  if (!policy.includes("'sha256-" + digest + "'")) throw Error("Update CSP for inline script: " + digest);
}
await writeFile("dist/index.html", page);

// Serve useful HTML before the live feed connects. Keep all scores client-side.
for (const [view, path] of Object.entries(paths)) {
  if (view === "home") continue;
  const { title, summary, url } = metadata(view);
  const schema = {
    "@context": "https://schema.org", "@type": "CollectionPage",
    name: title, description: summary, url,
    isPartOf: { "@type": "WebSite", "@id": origin + "/#website", name: "ShuttlerHub", url: origin + "/" },
  };
  const html = page
    .replace(/<!-- ShuttlerHub opener:[\s\S]*?<!-- end ShuttlerHub opener -->/, "")
    .replace('<section id="overview"', '<section hidden id="overview"')
    .replace(`<section hidden data-page="${view}">`, `<section data-page="${view}">`)
    .replace(/<title>.*?<\/title>/, "<title>" + title + "</title>")
    .replace(/(<link rel="canonical" href=")[^"]+/, "$1" + url)
    .replace(/(<meta\s+(?:name|property)="(description|og:description|twitter:description|og:title|twitter:title|og:url)"\s+content=")[^"]+/g,
      (_, prefix, tag) => prefix + (tag === "og:url" ? url : tag.endsWith("title") ? title : summary))
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/,
      '<script type="application/ld+json">' + JSON.stringify(schema) + '</script>');
  await mkdir("dist" + path, { recursive: true });
  await writeFile("dist" + path + "index.html", html);
}
