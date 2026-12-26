import test from "node:test";
import assert from "node:assert/strict";
import {newRallies} from "../point.js";
test("only appended points celebrate",()=>{
  for(const before of [undefined,[1,2],[1,2,1],[2]])assert.deepEqual(newRallies(before,[1,2]),[]);
  assert.deepEqual(newRallies([], [2]),[2]);
  assert.deepEqual(newRallies([1],[1,2,1,2]),[2,1,2]);
});

import {matchState} from "../scoring.js";
test("the active five-point edge follows the rally log, not the longest run", () => {
  const edge = points => matchState({points,best_of:1}).streakSide;
  assert.equal(edge([1,1,1,1]),0);
  assert.equal(edge([1,1,1,1,1]),1);
  assert.equal(edge([1,1,1,1,1,1]),1);
  assert.equal(edge([1,1,1,1,1,1,2]),0);
  assert.equal(edge([1,1,1,1,1,2,2,2,2,2]),2);
  assert.equal(edge(Array(21).fill(1)),0);
});
