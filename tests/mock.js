window.supabase = { createClient };
function createClient() {
  let signed = !!window.resumeAdmin, verified = signed;
  const state = {
    players: [
      "Aarav",
      "Dev",
      "Karan",
      "Ziya",
      "Parthib Dutta",
      "Abhishek Banerjee",
      "Rahul",
      "Rohan",
      "Arjun",
      "Mira",
      "Other",
      "Hidden",
    ].map((name, id) => ({
      name,
      id: String(id),
    })),
    tournaments: [],
    matches: [
      {
        id: "1",
        name: "Friday doubles",
        created_at: new Date().toISOString(),
        venue: "Club court 1",
        format: "doubles",
        best_of: 3,
        team_a_ids: ["4", "5"],
        team_b_ids: ["6", "1"],
        team_a: ["Parthib Dutta", "Abhishek Banerjee"],
        team_b: ["Rahul", "Dev"],
        points: Array(11).fill(1),
        published: true,
      },
      {
        id: "2",
        name: "Club singles",
        created_at: new Date(Date.now() - 1000).toISOString(),
        venue: "Club court 2",
        format: "singles",
        best_of: 1,
        team_a_ids: ["1"],
        team_b_ids: ["7"],
        team_a: ["Dev"],
        team_b: ["Rohan"],
        points: Array(21).fill(2),
        published: true,
      },
    ],
  };
  window.state = state;
  // Deliberately smaller than one app page. Exercise keyset pagination in every suite.
  state.pageCap = 2;
  let nextId = 20;
  const labels = (ids) =>
    ids.map((id) => {
      const player = state.players.find((p) => p.id === id);
      if (!player) throw Error("Unknown player ID: " + id);
      return player.name;
    });
  function hydrate(row) {
    if (row.entrant_ids) row.entrants = labels(row.entrant_ids);
    if (row.team_a_ids) {
      row.team_a = labels(row.team_a_ids);
      row.team_b = labels(row.team_b_ids);
    }
    return row;
  }
  function visible(table, row) {
    if (signed) return true;
    return (
      table !== "players" &&
      row.published &&
      !row.archived_at &&
      (!row.tournament_id ||
        state.tournaments.some(
          (t) => t.published && t.id === row.tournament_id,
        ))
    );
  }
  return {
    auth: {
      mfa: {
        getAuthenticatorAssuranceLevel: () => ({data:{currentLevel:verified?"aal2":"aal1"}}),
        listFactors: () => ({data:{totp:window.setup ? [] : [{id:"existing"}]}}),
        enroll: () => ({data:{id:"new",totp:{qr_code:"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>"}}}),
        challengeAndVerify({factorId,code}) {
          if (!signed || !factorId || code !== "123456") return {error:Error("Invalid")};
          verified = true;
          return {data:{}};
        }
      },
      async getUser() {
        if (window.networkDown) return {data:{user:null},error:Error("offline")};
        return { data: { user: signed && {id:"mock"} } };
      },
      async getSession() {
        return { data: { session: signed } };
      },
      onAuthStateChange() {},
      signInWithOtp(o) {
        window.sent = o.options;
        return {};
      },
      verifyOtp(o) {
        window.checked = o.options;
        if (o.token !== "01234567") return { error: Error("Bad code") };
        signed = true;
        return {};
      },
      async signOut(options) {
        if (options?.scope === "others") {
          window.othersRevoked = true;
          return {};
        }
        window.logoutScope = options?.scope || "global";
        signed = verified = false;
        return {};
      },
    },
    rpc(name, args) {
      if (name === "is_shuttlerhub_admin") return { data: signed };
      if (!verified) return { error:{code:"42501"} };
      if (name === "club_security") {
        if (window.checkUnavailable) return {error:Error("offline")};
        const devices = [{current:true,verified:true,platform:"Android",browser:"Chrome",started:new Date().toISOString()}];
        if (window.secondLogin && !window.othersRevoked)
          devices.push({current:false,verified:!window.incomplete,platform:"Windows",browser:"Edge",started:window.secondLogin});
        return {data:{devices,activity:args.include_activity ? [
          {kind:"Changed score",label:"Friday doubles",who:"You",object_type:"matches",happened_at:new Date().toISOString()},
          {kind:"Created",label:"Club singles",who:"You",object_type:"matches",happened_at:new Date().toISOString()}
        ] : []}};
      }
      if (name === "club_export") return {data:{format:"shuttlerhub-v1",created:new Date().toISOString(),
        players:state.players,matches:state.matches,tournaments:state.tournaments}};
      if (name === "club_recover") {
        window.recoverAttempts = (window.recoverAttempts || 0) + 1;
        return {error:{message:"Club not empty"}};
      }
      return {error:Error("Unknown procedure")};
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
      const data = state[table];
      const filter = {};
      let out, changes, cursor, limit;
      return {
        select() {
          return this;
        },
        order(column) {
          if (column !== "id") throw Error("Expected ID cursor");
          return this;
        },
        gt(column, value) {
          if (column !== "id") throw Error("Expected ID cursor");
          cursor = value;
          return this;
        },
        range(start, end) {
          if (start !== 0) throw Error("Expected keyset pagination");
          limit = end + 1;
          return this;
        },
        insert(row) {
          if (!signed) throw Error("Admin required");
          if (
            table === "matches" &&
            (!row.team_a_ids || !row.team_b_ids || row.team_a || row.team_b)
          )
            throw Error("Expected team IDs only");
          if (table === "tournaments" && (!row.entrant_ids || row.entrants))
            throw Error("Expected entrant IDs only");
          out = hydrate({
            id: String(++nextId),
            created_at: new Date().toISOString(),
            points: [],
            ...row,
          });
          data.unshift(out);
          return this;
        },
        single() {
          return { data: structuredClone(out) };
        },
        upsert(rows) {
          rows.forEach((x) => this.insert(x));
          return {};
        },
        update(values) {
          changes = values;
          return this;
        },
        is(k, v) {
          return this.eq(k, v);
        },
        eq(k, v) {
          filter[k] = v;
          if (k === "id") out = data.find((x) => x.id === v);
          return this;
        },
        then(resolve) {
          if (limit) {
            const rows = data
              .filter(
                (x) =>
                  visible(table, x) &&
                  (cursor === undefined || x.id > cursor) &&
                  (!("archived_at" in filter) || !x.archived_at),
              )
              .sort((a, b) => (a.id < b.id ? -1 : 1));
            const page = rows.slice(0, Math.min(state.pageCap, limit));
            return resolve({ data: structuredClone(page), count: rows.length });
          }
          if (changes) {
            if (
              !out ||
              !signed ||
              (changes.archived_at && (out.tournament_id || out.archived_at)) ||
              Object.entries(filter).some(([k,v]) => k !== "points" && (out[k] ?? null) !== v) ||
              (filter.points &&
                filter.points !== "{" + out.points.join(",") + "}")
            )
              return resolve({ data: [] });
            if (
              table === "players" && changes.name &&
              data.some(
                (p) =>
                  p !== out &&
                  p.name.toLowerCase() === changes.name.toLowerCase(),
              )
            )
              return resolve({ error: { code: "23505" } });
            Object.assign(out, changes);
            if (table === "players") {
              state.matches.forEach(hydrate);
              state.tournaments.forEach(hydrate);
            }
          }
          resolve({ data: [structuredClone(out)] });
        },
      };
    },
  };
}
