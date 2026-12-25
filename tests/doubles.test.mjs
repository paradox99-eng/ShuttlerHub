import test from "node:test";
import assert from "node:assert/strict";
import { matchState } from "../scoring.js";

const lineup = (points, options = {}) => {
  const s = matchState({ format: "doubles", points, best_of: 3, ...options });
  return [s.server, s.serverIndex, s.receiverIndex];
};

test("same server changes courts, then service passes to the receiver's partner", () => {
  assert.deepEqual(lineup([]), [1, 0, 0]);
  assert.deepEqual(lineup([1]), [1, 0, 1]);
  assert.deepEqual(lineup([1, 1]), [1, 0, 0]);
  assert.deepEqual(lineup([1, 1, 2]), [2, 1, 1]);
  assert.deepEqual(lineup([1, 1, 2, 2]), [2, 1, 0]);
  assert.deepEqual(lineup([1, 1, 2, 2, 1]), [1, 1, 0]);
});

test("all four partners rotate with either starting side and any initial pair", () => {
  for (const side of [1, 2]) for (const server of [0, 1]) for (const receiver of [0, 1]) {
    const options = { first_server: (side === 1 ? "a" : "b") + (server + 1), first_receiver: receiver + 1 };
    const points = [];
    const cycle = [server, 1 - receiver, 1 - server, receiver, server];
    for (const [i, expected] of cycle.entries()) {
      const serving = i % 2 ? 3 - side : side;
      assert.deepEqual(lineup(points, options).slice(0, 2), [serving, expected]);
      points.push(serving, 3 - serving);
    }
  }
});

test("new games use their own lineup and undo restores the previous game", () => {
  const options = { game2_server: 2, game2_receiver: 2, game3_server: 2, game3_receiver: 1 };
  const points = Array(21).fill(2);
  assert.deepEqual(lineup(points, options), [2, 1, 1]);
  points.push(...Array(21).fill(1));
  assert.deepEqual(lineup(points, options), [1, 1, 0]);
  points.pop();
  assert.deepEqual(lineup(points, options), [1, 0, 1]);
  points.push(1, ...Array(21).fill(2));
  assert.deepEqual(lineup(points, options), [2, null, null]);
});
