// 미리보기 전용 가짜 claude 런타임: db(메모리 + localStorage), user, sample.
// 실제 아티팩트에는 포함하지 않는다. preview.html 에서만 불러온다.
(() => {
  const KEY = "mockdb-v1";
  const params = new URLSearchParams(location.search);
  const OWNER = params.get("owner") !== "0";
  let data = null, seedP = null;
  const listeners = [];

  function persist() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} }
  async function load() {
    if (data) return data;
    if (!seedP) seedP = (async () => {
      try { const s = localStorage.getItem(KEY); if (s && !params.has("reset")) { data = JSON.parse(s); return data; } } catch (e) {}
      const seed = await (await fetch("seed/seed.json")).json();
      data = { shelves: seed.shelves || {}, books: seed.books, summaries: seed.summaries, marks: {} };
      persist(); return data;
    })();
    return seedP;
  }
  const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
  const docSnap = (col, id) => {
    const v = data[col] && data[col][id];
    return { id, exists: v != null, data: () => (v == null ? undefined : Object.freeze(clone(v))), metadata: { fromCache: false, hasPendingWrites: false } };
  };
  function emit(col) {
    for (const l of listeners) if (l.col === col) l.fire();
  }
  function collection(col) {
    const q = {
      path: col,
      doc: (id) => doc(col + "/" + id),
      where: () => q, orderBy: () => q, limit: () => q,
      async get() { await load(); const ids = Object.keys(data[col] || {}).sort(); const docs = ids.map((i) => docSnap(col, i)); return { docs, size: docs.length, empty: !docs.length, docChanges: () => docs.map((d, n) => ({ type: "added", doc: d, oldIndex: -1, newIndex: n })), metadata: { fromCache: false, hasPendingWrites: false } }; },
      onSnapshot(next, error) {
        let prev = new Map(); let dead = false;
        const l = {
          col,
          fire() {
            if (dead) return;
            const ids = Object.keys(data[col] || {}).sort();
            const docs = ids.map((i) => docSnap(col, i));
            const changes = [];
            docs.forEach((d, n) => {
              const before = prev.get(d.id);
              const now = JSON.stringify(data[col][d.id]);
              if (before === undefined) changes.push({ type: "added", doc: d, oldIndex: -1, newIndex: n });
              else if (before !== now) changes.push({ type: "modified", doc: d, oldIndex: n, newIndex: n });
            });
            for (const id of prev.keys()) if (!ids.includes(id)) changes.push({ type: "removed", doc: { id, exists: true, data: () => ({}), metadata: { fromCache: false, hasPendingWrites: false } }, oldIndex: 0, newIndex: -1 });
            prev = new Map(ids.map((i) => [i, JSON.stringify(data[col][i])]));
            next({ docs, size: docs.length, empty: !docs.length, docChanges: () => changes, metadata: { fromCache: false, hasPendingWrites: false } });
          },
        };
        listeners.push(l);
        load().then(() => setTimeout(() => l.fire(), 30));
        return () => { dead = true; };
      },
    };
    return q;
  }
  function doc(path) {
    const parts = path.split("/");
    if (parts.length % 2) throw new TypeError("document path needs an even number of segments: " + path);
    const col = parts.slice(0, -1).join("/"), id = parts[parts.length - 1];
    return {
      id, path,
      async get() { await load(); return docSnap(col, id); },
      async set(v) { await load(); if (!OWNER) throw { code: "invalid_argument", message: "not owner" }; (data[col] ||= {})[id] = clone(v); persist(); setTimeout(() => emit(col), 10); },
      async update(v) { await load(); if (!data[col] || !data[col][id]) throw { code: "invalid_argument", message: "missing" }; Object.assign(data[col][id], clone(v)); persist(); setTimeout(() => emit(col), 10); },
      async delete() { await load(); if (data[col]) delete data[col][id]; persist(); setTimeout(() => emit(col), 10); },
      onSnapshot(next) { load().then(() => next(docSnap(col, id))); return () => {}; },
      collection: (sub) => collection(path + "/" + sub),
    };
  }
  const db = { doc, collection };
  const user = {
    async isOwner() { return OWNER; }, async canEdit() { return OWNER; }, async can() { return OWNER; },
    async id() { return "u_mockviewer000000000000"; }, async me() { return { id: "u_mockviewer000000000000", name: "미리보기", guest: false }; },
  };
  async function sample(input, opts = {}) {
    await load();
    const first = Object.values(data.summaries)[0];
    const text = first ? first.md : "## 한 줄로 말하면\n> 미리보기용 요약이다.";
    let acc = "";
    for (let i = 0; i < text.length; i += 400) {
      if (opts.signal && opts.signal.aborted) throw { code: "cancelled", message: "cancelled" };
      acc = text.slice(0, i + 400); opts.onText && opts.onText({ text: acc, delta: text.slice(i, i + 400) });
      await new Promise((r) => setTimeout(r, 20));
    }
    return { text, truncated: false, modelTierApplied: "complex" };
  }
  sample.json = async () => [
    { title: "미리보기 추천 도서 1", author: "가상 저자", area: "리더십", why: "미리보기용 가짜 추천이다." },
    { title: "미리보기 추천 도서 2", author: "가상 저자", area: "경영", why: "미리보기용 가짜 추천이다." },
    { title: "미리보기 추천 도서 3", author: "가상 저자", area: "심리", why: "미리보기용 가짜 추천이다." },
    { title: "미리보기 추천 도서 4", author: "가상 저자", area: "자녀교육", why: "미리보기용 가짜 추천이다." },
    { title: "미리보기 추천 도서 5", author: "가상 저자", area: "인생 2막", why: "미리보기용 가짜 추천이다." },
    { title: "미리보기 추천 도서 6", author: "가상 저자", area: "자기계발", why: "미리보기용 가짜 추천이다." },
  ];
  sample.limits = async () => ({ modelTiers: ["quick", "default", "complex"] });
  const caps = { db, user, sample };
  window.claude = { use: (name) => new Promise((r) => setTimeout(() => r(caps[name] || null), 50)) };
})();
