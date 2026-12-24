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
        changes;
      return {
        select() {
          return this;
        },
        order() {
          return { data: data.filter((x) => signed || x.published) };
        },
        insert(row) {
          out = { id: String(data.length + 1), points: [], ...row };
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
        eq(k, v) {
          if (k === "id") {
            out = data.find((x) => x.id === v);
            Object.assign(out, changes);
          }
          return this;
        },
        then(resolve) {
          resolve({ data: [out] });
        },
      };
    },
  };
}
