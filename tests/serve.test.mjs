import { test } from "node:test";
import assert from "node:assert/strict";
import { matchState } from "../scoring.js";

test("opening server sets the side without adding a rally", () => {
  for (const first_server of [undefined, "a1", "a2", "b1", "b2"]) {
    const state = matchState({ first_server, points: [], best_of: 1 });
    assert.equal(state.server, first_server?.startsWith("b") ? 2 : 1);
    assert.deepEqual(state.totals, [0, 0]);
    assert.deepEqual(state.longest, [0, 0]);
  }
});

test("rallies and subsequent games override the opener, undo restores it", () => {
  const match = { first_server: "b2", best_of: 3, points: [1] };
  assert.equal(matchState(match).server, 1);
  match.points.pop();
  assert.equal(matchState(match).server, 2);
  match.points = Array(21).fill(1);
  assert.equal(matchState(match).server, 1);
});
