import { test } from "node:test";
import assert from "node:assert/strict";
import { matchState } from "../scoring.js";

const run = (side, n) => Array(n).fill(side);
const first = run(1, 21);
const split = [...first, ...run(2, 21)];
const change = (points, best_of = 3) => matchState({ points, best_of }).changeEnds;

test("switch only between games with another game to play", () => {
  assert.equal(change(first), true);
  assert.equal(change(split), true);
  assert.equal(change([...first, 2]), false);
  assert.equal(change(first, 1), false);
  assert.equal(change([...first, ...first]), false);
  assert.equal(change([...split, ...first]), false);
});

test("only the first side to 11 in game three triggers a mid-game switch", () => {
  for (const side of [1, 2]) {
    assert.equal(change(run(side, 11)), false);
    assert.equal(change([...first, ...run(side, 11)]), false);
    const points = [...split, ...Array(10).fill([1, 2]).flat()];
    assert.equal(change(points), false);
    points.push(side);
    assert.equal(change(points), true);
    points.push(3 - side);
    assert.equal(change(points), false);
    points.pop();
    assert.equal(change(points), true);
  }
});
