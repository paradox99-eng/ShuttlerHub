import assert from "node:assert/strict";
import test from "node:test";
import { clubDay, matchDay, weekBounds, weekMatches, recentResults, rematchRow } from "../club.js";
import { pendingFixtures } from "../cups.js";

const result = {
  name: "Open", best_of: 1, format: "doubles", id: "1", published: true,
  team_a_ids: ["Ana", "Meera"], team_b_ids: ["Dev", "Mira"], points: Array(21).fill(2),
  venue: "Court 1", match_date: "2026-12-28", tournament_id: "cup",
  first_server: "b2", first_receiver: 2,
};
test("Monday to Sunday IST, including year boundaries and legacy rows", () => {
  assert.equal(clubDay("2026-12-27T18:30:00Z"), "2026-12-28");
  assert.equal(matchDay({created_at:"2026-12-27T18:29:59Z"}), "2026-12-27");
  assert.deepEqual(weekBounds("2027-01-03"), ["2026-12-28","2027-01-03"]);
  assert.deepEqual(weekBounds("2027-01-04"), ["2027-01-04","2027-01-10"]);
  const sunday = {...result, match_date:"2027-01-03"};
  assert.deepEqual(weekMatches([result, sunday, {...result, published:false},
    {...result, points:[1]}, {...result, match_date:"2027-01-04"}], "2027-01-03"), [result,sunday]);
});
test("last five public finishes by exact player, newest first", () => {
  const matches = Array.from({length:7}, (_,i) => ({...result, match_date:"2026-12-1"+i}));
  matches.push({...result, published:false}, {...result,points:[]});
  assert.deepEqual(recentResults(matches,"Mira").map(matchDay),matches.slice(2,7).reverse().map(matchDay));
  assert.deepEqual(recentResults(matches,"Mir"),[]);
  assert.equal(recentResults(matches,"Meera").length,5);
});
test("rematches keep both pairs and privacy but reset the score and bracket", () => {
  const fresh = rematchRow({...result,published:false});
  assert.deepEqual(fresh.team_a_ids,result.team_a_ids);
  assert.deepEqual(fresh.team_b_ids,result.team_b_ids);
  assert.equal(fresh.venue,result.venue);
  assert.equal(fresh.published,false);
  assert.equal(fresh.first_server,"b2");
  assert.equal(fresh.match_date,clubDay());
  assert.deepEqual(fresh.points,[]);
  assert.ok(!fresh.id && !fresh.tournament_id);
});
test("cup fixtures inherit venue and date", () => {
  const rows = pendingFixtures({...result,entrant_ids:["A","B","C","D","E","F","G","H"]},[]);
  assert.ok(rows.length === 2 && rows.every(m=>m.venue===result.venue && m.match_date===result.match_date));
});
