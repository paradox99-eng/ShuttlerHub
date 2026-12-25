import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("social cards reference the same lightweight image before inline styles", async () => {
  const html = await readFile("index.html", "utf8");
  const early = html.split('<link rel="stylesheet"')[0].slice(0, 4096);
  for (const tag of ["og:title", "og:description", "og:url", "og:image", "twitter:image"]) {
    assert.ok(early.includes('="' + tag + '"'), tag);
  }
  const url = "https://shuttlerhub.vercel.app/shuttlerhub-preview.jpg";
  assert.equal(early.split(url).length - 1, 2);
  const image = await readFile("shuttlerhub-preview.jpg");
  assert.equal(image.readUInt16BE(0), 0xffd8);
  assert.equal(image.readUInt16BE(image.length - 2), 0xffd9);
  assert.ok(image.length < 300000);
});
