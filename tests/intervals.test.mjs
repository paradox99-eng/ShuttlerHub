import { test } from "node:test";
import assert from "node:assert/strict";
import { matchState } from "../scoring.js";
const score = (points, best_of = 1) => matchState({ points, best_of });
const run = (p, n) => Array(n).fill(p);
const tied = (n) => Array(n).fill([1, 2]).flat();
test("interval only on first side reaching eleven", () => {
  assert.equal(score([...tied(10), 1]).interval.seconds, 60);
  assert.equal(score(tied(11)).interval, null);
});
test("deuce and sudden death at 29 all", () => {
  assert.equal(score([...tied(20), 2]).winner, 0);
  assert.equal(score([...tied(20), 2, 2]).winner, 2);
  for (const side of [1, 2])
    assert.equal(score([...tied(29), side]).winner, side);
});
test("best of three and between-game reset", () => {
  const game = run(1, 21),
    two = [...game, ...run(2, 21)];
  assert.equal(score(game, 3).interval.seconds, 120);
  assert.equal(score(game, 3).a, 0);
  assert.equal(score(two, 3).winner, 0);
  assert.equal(score([...two, ...run(2, 20)], 3).matchPoint, true);
  assert.equal(score([...two, ...game], 3).winner, 1);
});
test("undo and statistics", () => {
  const points = [2, 2, ...run(1, 21)];
  assert.deepEqual(score(points).longest, [21, 2]);
  assert.equal(score(points.slice(0, -1)).winner, 0);
  assert.equal(score(points.slice(0, 2)).server, 2);
});
