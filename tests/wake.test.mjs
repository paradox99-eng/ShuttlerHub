import test from "node:test";
import assert from "node:assert/strict";
import { screenWakeLock } from "../wake.js";

function sentinel() {
  const lock = new EventTarget();
  lock.release = async () => {
    lock.released = true;
    lock.dispatchEvent(new Event("release"));
  };
  return lock;
}

test("duplicate requests share a lock and system release allows reacquisition", async () => {
  const calls = [], states = [];
  const update = screenWakeLock({
    request(type) {
      assert.equal(type, "screen");
      const lock = sentinel();
      calls.push(lock);
      return lock;
    },
  }, state => states.push(state));
  await Promise.all([update(true), update(true)]);
  await update(true);
  assert.equal(calls.length, 1);
  await calls[0].release();
  await update(true);
  await update(false);
  assert.equal(calls[1].released, true);
  assert.deepEqual(states, [true, false, true, false]);
});

test("leaving before a request resolves releases the late lock", async () => {
  let resolve;
  const lock = sentinel();
  const states = [];
  const update = screenWakeLock({
    request: () => new Promise(done => { resolve = done; }),
  }, state => states.push(state));
  const pending = update(true);
  await update(false);
  resolve(lock);
  await pending;
  assert.equal(lock.released, true);
  assert.deepEqual(states, []);
});

test("unsupported or denied wake locks leave scoring alone", async () => {
  const states = [];
  for (const api of [undefined, { request: async () => { throw Error("Denied"); } }]) {
    const update = screenWakeLock(api, state => states.push(state));
    await update(true);
    await update(false);
  }
  assert.deepEqual(states, []);
});
