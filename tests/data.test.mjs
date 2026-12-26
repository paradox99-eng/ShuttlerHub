import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { loadClub, readPages } from "../data.js";
import { standings, findPlayer } from "../standings.js";
import { recentResults } from "../club.js";

const mock = await readFile(new URL("./mock.js", import.meta.url), "utf8");
function fixture() {
  const window = {};
  vm.runInNewContext(mock, { window, structuredClone });
  const db = window.supabase.createClient();
  return { db, state: window.state };
}

test("1,203 results with tied timestamps, a server cap and a win on the oldest page", async () => {
  const { db, state } = fixture();
  state.pageCap = 71;
  const result = state.matches[1];
  state.matches = Array.from({ length: 1203 }, (_, i) => ({
    ...result,
    id: String(i).padStart(5, "0"),
    points: Array(21).fill(i === 1202 ? 1 : 2),
    created_at: i === 1202 ? "2020-01-01T00:00:00Z" : "2026-01-01T00:00:00Z",
  })).reverse();
  state.matches.push({ ...result, id: "hidden", published: false });
  const { matches, players, cups } = await loadClub(db, false, false);
  assert.equal(matches.length, 1203);
  assert.equal(new Set(matches.map((m) => m.id)).size, 1203);
  assert.equal(matches.at(-1).id, "01202");
  assert.equal(players.length, 0);
  assert.equal(cups, null);
  assert.deepEqual(
    standings(matches).map((p) => p.wins),
    [1202, 1],
  );
});

test("new ID links persist across a rename, and ambiguous old names never merge", () => {
  const { state } = fixture();
  const old = state.matches[1];
  const latest = { ...old, team_b: ["Ray"] };
  const unrelated = { ...old, team_b_ids: ["another"], team_b: ["Ray"] };
  const list = [latest, old, unrelated, { ...latest, published: false }];
  assert.equal(findPlayer([old], "Rohan").id, "7");
  assert.equal(findPlayer(list, "7").name, "Ray");
  assert.equal(findPlayer(list, "Ray"), null);
  assert.equal(recentResults(list, "7").length, 2);
  assert.equal(standings(list).length, 3);
  assert.equal(findPlayer(list, "1").opponents.size, 2);
});

test("stale fetches discard partial pages after a session or route change", async () => {
  const { db, state } = fixture();
  state.pageCap = 1;
  let calls = 0;
  const rows = await readPages(db, "matches", () => ++calls < 3);
  assert.deepEqual(rows, []);
});

test("a failed later page never becomes a partial ranking", async () => {
  const { db, state } = fixture();
  state.pageCap = 1;
  const from = db.from;
  let count = 0;
  db.from = (table) => {
    const query = from(table);
    if (++count === 2)
      query.then = (resolve) => resolve({ error: Error("offline") });
    return query;
  };
  await assert.rejects(readPages(db, "matches"), /offline/);
});

test("archive is excluded even from the admin's active history", async () => {
  const { db, state } = fixture();
  db.auth.verifyOtp({ token: "01234567" });
  Object.assign(state.matches[1], {
    published: false,
    archived_at: "2026-12-25",
  });
  const result = await loadClub(db, true, true);
  assert.equal(result.matches.length, 1);
  assert.equal(result.players.length, state.players.length);
});
