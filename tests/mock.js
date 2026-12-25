window.supabase = { createClient };
function createClient() {
  let signed = false;
  const state = {
    players: ["Aarav", "Dev", "Karan", "Ziya"].map((name, id) => ({
      name,
      id: String(id),
    })),
    tournaments: [],
    matches: [
      {
        id: "1",
        name: "Friday doubles",
        created_at: new Date().toISOString(), venue: "Club court 1",
        format: "doubles",
        best_of: 3,
        team_a: ["Parthib Dutta", "Abhishek Banerjee"],
        team_b: ["Rahul", "Dev"],
        points: Array(11).fill(1),
        published: true,
      },
      {
        id: "2",
        name: "Club singles",
        created_at: new Date().toISOString(), venue: "Club court 2",
        format: "singles",
        best_of: 1,
        team_a: ["Dev"],
        team_b: ["Rohan"],
        points: Array(21).fill(2),
        published: true,
      },
    ],
  };
  window.state = state;
  return {
    auth: {
      async getUser() {
        return { data: { user: signed } };
      },
      async getSession() {
        return { data: { session: signed } };
      },
      onAuthStateChange() {},
      signInWithOtp() {
        return {};
      },
      verifyOtp(o) {
        if (o.token !== "01234567") return { error: Error("Bad code") };
        signed = true;
        return {};
      },
      signOut() {
        signed = false;
        return {};
      },
    },
    rpc() {
      return { data: true };
    },
    channel() {
      return {
        on(a, b, f) {
          window.reloadData = f;
          return this;
        },
        subscribe() {},
      };
    },
    from(table) {
      let data = state[table],
        out,
        changes, deleting = false, filter = {};
      return {
        select() {
          return this;
        },
        order() {
          return { data: data.filter((x) => signed || x.published) };
        },
        insert(row) {
          out = { id: String(data.length + 1), created_at: new Date().toISOString(), points: [], ...row };
          data.unshift(out);
          return this;
        },
        single() {
          return { data: out };
        },
        upsert(rows) {
          rows.forEach((x) => this.insert(x));
          return {};
        },
        update(values) {
          changes = values;
          return this;
        },
        delete() {
          deleting = true;
          return this;
        },
        is(k, v) {
          return this.eq(k, v);
        },
        eq(k, v) {
          filter[k] = v;
          if (k === "id") {
            out = data.find((x) => x.id === v);

          }
          return this;
        },
        then(resolve) {
          if (changes || deleting) {
            if (!out || !signed || (deleting && out.tournament_id != null) ||
                (filter.name && filter.name !== out.name) ||
                (filter.points && filter.points !== "{" + out.points.join(",") + "}"))
              return resolve({ data: [] });
            if (deleting) data.splice(data.indexOf(out), 1);
            else {
              if (table === "players") {
                if (data.some(p => p !== out && p.name.toLowerCase() === changes.name.toLowerCase()))
                  return resolve({ error: { code: "23505" } });
                const rename = n => n === out.name ? changes.name : n;
                for (const m of state.matches) {
                  m.team_a = m.team_a.map(rename);
                  m.team_b = m.team_b.map(rename);
                }
                for (const t of state.tournaments) t.entrants = t.entrants.map(rename);
              }
              Object.assign(out, changes);
            }
          }
          resolve({ data: [out] });
        },
      };
    },
  };
}
