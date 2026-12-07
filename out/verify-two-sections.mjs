const B = 'https://desho2050.github.io/abu-badawy-feed';
(async () => {
  const deadline = Date.now() + 200000;
  let last;
  for (;;) {
    const idx = await (await fetch(B + '/data/index.json?x=' + Date.now(), { cache: 'no-store' })).json();
    const got = ['emergency_numbers', 'jobs'].map((id) => idx.sections.find((s) => s.id === id));
    last = { indexHas: got.map((s) => s && { order: s.order, layout: s.layout, icon: s.icon, home: s.home }) };
    if (got.every(Boolean)) break;
    if (Date.now() > deadline) { last.timedOut = true; break; }
    await new Promise((r) => setTimeout(r, 10000));
  }
  for (const id of ['emergency_numbers', 'jobs']) {
    const r = await fetch(B + '/data/sections/' + id + '.json?x=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) { last[id] = 'HTTP ' + r.status; continue; }
    const j = await r.json();
    last[id] = {
      items: j.items.length,
      first: JSON.stringify(j.items[0] || null).slice(0, 700),
      titles: j.items.map((i) => i.title).slice(0, 14).join(' / '),
      noteLen: (j.note || '').length,
      updatedAt: j.updatedAt,
    };
  }
  console.log(JSON.stringify(last, null, 1));
})();
