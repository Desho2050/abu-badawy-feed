const B = 'https://desho2050.github.io/abu-badawy-feed';
(async () => {
  const deadline = Date.now() + 200000;
  let last;
  for (;;) {
    const idx = await (await fetch(B + '/data/index.json?x=' + Date.now(), { cache: 'no-store' })).json();
    const p = await (await fetch(B + '/data/sections/prophets_stories.json?x=' + Date.now(), { cache: 'no-store' })).json();
    const t = await (await fetch(B + '/data/sections/tarbiyah.json?x=' + Date.now(), { cache: 'no-store' })).json();
    last = {
      updatedAt: p.updatedAt,
      prophetsNote: p.note.length,
      prophetsTail: p.note.slice(-24),
      prophetsItems: p.items.length,
      prophetsOrder: idx.sections.find((s) => s.id === 'prophets_stories').order,
      tarbiyahNote: t.note.length,
      tarbiyahItems: t.items.length,
    };
    if (last.prophetsNote < 400) break;
    if (Date.now() > deadline) { last.timedOut = true; break; }
    await new Promise((r) => setTimeout(r, 12000));
  }
  console.log(JSON.stringify(last, null, 1));
})();
