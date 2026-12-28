import { origin, paths, routeFor, metadata } from "../pages.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("crawler files and structured data cover the public routes", async () => {
  const [html, sitemap, robots, offline] = await Promise.all(
    ["index.html", "sitemap.xml", "robots.txt", "offline.html"].map(path => readFile(path, "utf8")),
  );
  const root = "https://shuttlerhub.vercel.app/";
  assert.ok(html.includes('rel="canonical" href="' + root + '"'));
  assert.deepEqual([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]), Object.values(paths).map(path => origin + path));
  assert.ok(robots.includes("Sitemap: " + root + "sitemap.xml"));
  assert.match(offline, /name="robots" content="noindex"/);
  const json = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
  const [site, app] = JSON.parse(json)["@graph"];
  assert.equal(site["@type"], "WebSite");
  assert.equal(app["@type"], "WebApplication");
  assert.equal(site.url, root);
  assert.equal(app.url, root);
  assert.equal(app.isPartOf["@id"], site["@id"]);
});

test("navigation resets metadata and treats public names as text", async () => {
  const description = { content: "Home description" };
  globalThis.document = { title: "Home", querySelector: selector => selector === 'meta[name="description"]' ? description : null };
  try {
    const { updateMetadata } = await import("../seo.js");
    const titles = new Set(), summaries = new Set();
    for (const view of ["home", "history", "matches", "rankings", "tournaments", "player", "match"]) {
      updateMetadata(view);
      titles.add(document.title);
      summaries.add(description.content);
    }
    assert.equal(titles.size, 7);
    assert.equal(summaries.size, 7);
    updateMetadata("match", { name: "Final", team_a: ["A", "B"], team_b: ["C", "D"] });
    assert.match(document.title, /A \/ B vs C \/ D/);
    updateMetadata("player", { name: "A & B" });
    assert.match(description.content, /A & B/);
    updateMetadata("home");
    assert.equal(document.title, metadata("home").title);
    assert.equal(description.content, metadata("home").summary);
  } finally {
    delete globalThis.document;
  }
});

test("public routes support old links and keep private views out of the sitemap", () => {
  assert.deepEqual(Object.values(paths), ["/", "/live/", "/tournaments/", "/results/", "/rankings/"]);
  for (const [key, pathname] of Object.entries(paths)) {
    assert.equal(routeFor({pathname, hash: ""}), key);
    assert.equal(routeFor({pathname: "/", hash: "#" + key}), key);
    assert.equal(routeFor({pathname, hash: "#match/123"}), "match/123");
    assert.equal(metadata(key).url, origin + pathname);
  }
});
