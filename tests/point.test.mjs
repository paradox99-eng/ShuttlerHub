import test from "node:test";
import assert from "node:assert/strict";
import {newRallies} from "../point.js";
test("only appended points celebrate",()=>{
  for(const before of [undefined,[1,2],[1,2,1],[2]])assert.deepEqual(newRallies(before,[1,2]),[]);
  assert.deepEqual(newRallies([], [2]),[2]);
  assert.deepEqual(newRallies([1],[1,2,1,2]),[2,1,2]);
});
