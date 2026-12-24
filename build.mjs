import { copyFile, mkdir } from "node:fs/promises";
await mkdir("dist", { recursive: true });
for (const file of [
  "index.html",
  "app.js",
  "style.css",
  "scoring.js",
  "icon.svg",
  "flight.svg",
  "manifest.webmanifest",
  "offline.html",
  "sw.js",
  "og-image.png",
]) {
  await copyFile(file, "dist/" + file);
}
for (const file of ["supabase.js", "591.supabase.js"])
  await copyFile(
    "node_modules/@supabase/supabase-js/dist/umd/" + file,
    "dist/" + file,
  );
