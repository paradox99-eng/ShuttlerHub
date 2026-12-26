import test from "node:test";
import assert from "node:assert/strict";
import { bracketPlan, pendingFixtures } from "../cups.js";

for (const format of ["singles", "doubles"]) {
  for (const size of [4, 8, 16]) {
    test(format + " knockout with " + size + " teams", () => {
      const width = format === "doubles" ? 2 : 1;
      const entrant_ids = Array.from({length: size * width}, (_, i) => "Player " + i);
      const cup = { id: "cup", name: "Open", format, entrant_ids, best_of: 3, published: false };
      const matches = [];
      let teams = Array.from({length: size}, (_, i) => entrant_ids.slice(i * width, (i + 1) * width));
      assert.equal(bracketPlan(cup, matches).length, size - 1);
      while (teams.length > 1) {
        const rows = pendingFixtures(cup, matches);
        assert.equal(rows.length, teams.length / 2);
        matches.push(...rows.map(row => ({...row, points: Array(21).fill(1)})));
        assert.deepEqual(pendingFixtures(cup, matches), []);
        teams = rows.map((row, i) => {
          assert.deepEqual(row.team_a_ids, teams[2*i]);
          assert.deepEqual(row.team_b_ids, teams[2*i+1]);
          assert.equal(row.format, format);
          assert.equal(row.published, false);
          const winner = i % 2 ? 1 : 2;
          matches[matches.length - rows.length + i].points = Array(42).fill(winner);
          return winner === 1 ? row.team_a_ids : row.team_b_ids;
        });
      }
      assert.equal(matches.length, size - 1);
      assert.deepEqual(pendingFixtures(cup, matches), []);
    });
  }
}
