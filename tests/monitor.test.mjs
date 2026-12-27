import { test } from "node:test";
import assert from "node:assert/strict";
import { backupDue, signInNotice } from "../monitor.js";

test("weekly reminders use confirmed dates and handle clock changes", () => {
  const now = 1800000000000, week = 604800000;
  for (const time of [null, NaN, 0, now+1, now-week]) assert.ok(backupDue(time, now));
  assert.equal(backupDue(now-week+1, now), false);
});

test("session notices distinguish incomplete MFA and never print device details", () => {
  assert.equal(signInNotice([]), "");
  assert.match(signInNotice([{verified:true}]), /Another session/);
  assert.match(signInNotice([{verified:true},{verified:true}]), /2 other/);
  const warning = signInNotice([{verified:false, browser:"private"}]);
  assert.match(warning, /2FA/);
  assert.doesNotMatch(warning, /private/);
});

import { checkSite } from "../scripts/availability.mjs";
const html = '<div id="featured"></div><button id="accountOpen"></button>' +
  '<script src="/assets/0123456789abcdef/app.js"></script>' +
  '<script src="/assets/0123456789abcdef/supabase.js"></script>';
function fakeSite(body, status = 200) {
  return async (url, options) => {
    assert.equal(options.redirect,"error");
    assert.equal(new URL(url).hostname,"shuttlerhub.vercel.app");
    const page = url.endsWith("/");
    return new Response(page ? body : "export {}", {
      status:page ? 200 : status,
      headers:{"content-type":page ? "text/html" : "text/javascript"}
    });
  };
}
test("availability check catches missing assets and invalid pages", async () => {
  await checkSite(fakeSite(html));
  await assert.rejects(checkSite(fakeSite("maintenance")), /markup/);
  await assert.rejects(checkSite(fakeSite(html, 503)), /503/);
  await assert.rejects(checkSite(fakeSite(html.replace("app.js","other.js"))), /Missing/);
});
