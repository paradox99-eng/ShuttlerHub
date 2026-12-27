import { test } from "node:test";
import assert from "node:assert/strict";
import { backupSummary } from "../account.js";
const backup = { format:"shuttlerhub-v1", created:"2026-01-02T12:00:00Z",
  players:[{},{}], tournaments:[], matches:[{}] };
test("review shows counts before recovery", () => {
  assert.match(backupSummary(backup), /2 players · 0 cups · 1 matches/);
});
test("recovery rejects missing tables, unknown format and empty rosters", () => {
  for (const value of [null, {}, {...backup, format:"v3"}, {...backup, matches:{}},
    {...backup, players:[]}, {...backup, created:"invalid"}])
    assert.throws(() => backupSummary(value));
});
