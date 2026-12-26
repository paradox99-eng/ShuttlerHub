// Search all completed matches, but keep the DOM small on clubs with long histories.
const batchSize = 24;
const normalize = (text) =>
  text.trim().replace(/\s+/g, " ").toLowerCase().normalize("NFC");

export function createHistory({ card, empty }) {
  const byId = (id) => document.getElementById(id);
  const list = byId("history");
  const search = byId("playerSearch");
  const more = byId("moreResults");
  let index = [];
  let limit = batchSize;

  function render() {
    const query = normalize(search.value);
    const results = query
      ? index.filter((item) => item.names.includes(query))
      : index;
    const count = results.length;
    list.replaceChildren(
      ...results.slice(0, limit).map((item) => card(item.match)),
    );
    if (!index.length) {
      list.append(
        empty(
          "No results yet",
          "Finished matches will appear here.",
          "history",
        ),
      );
    }
    list.classList.toggle("one-result", count === 1);
    byId("clearSearch").hidden = !search.value;
    byId("noPlayerResults").hidden = !index.length || count > 0;
    byId("resultCount").textContent = !index.length
      ? ""
      : count + (count === 1 ? " result" : " results");
    more.hidden = count <= limit;
  }

  function reset() {
    limit = batchSize;
    render();
  }
  more.onclick = () => {
    limit += batchSize;
    render();
  };
  search.oninput = reset;
  byId("clearSearch").onclick = () => {
    search.value = "";
    reset();
    search.focus();
  };
  return {
    clear() {
      search.value = "";
      index = [];
      reset();
    },
    update(matches) {
      index = matches.map((match) => ({
        match,
        names: [...match.team_a, ...match.team_b].map(normalize).join("\n"),
      }));
      render();
    },
  };
}
