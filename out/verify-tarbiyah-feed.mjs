const BASE = 'https://desho2050.github.io/abu-badawy-feed';
const G = '\uFDFA';

async function get(path) {
  const r = await fetch(BASE + path + (path.includes('?') ? '&' : '?') + 'v=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error(path + ' HTTP ' + r.status);
  return r.json();
}

async function once() {
  const idx = await get('/data/index.json');
  const sec = idx.sections.find((s) => s.id === 'tarbiyah');
  const file = await get('/data/sections/tarbiyah.json');
  const all = JSON.stringify(file);
  return {
    inIndex: !!sec,
    order: sec && sec.order,
    home: sec && sec.home,
    layout: sec && sec.layout,
    icon: sec && sec.icon,
    items: file.items.length,
    glyphInFile: all.split(G).length - 1,
    noteLen: file.note.length,
    noteTail: file.note.slice(-24),
    first: file.items[0].id,
    last: file.items[file.items.length - 1].id,
    updatedAt: file.updatedAt,
    maxLink: Math.max(...file.items.map((i) => i.link.length)),
  };
}

const deadline = Date.now() + 210000;
let last;
for (;;) {
  try {
    last = await once();
    if (last.inIndex && last.items === 15 && last.glyphInFile === 0) break;
  } catch (e) {
    last = { error: String(e).slice(0, 120) };
  }
  if (Date.now() > deadline) break;
  await new Promise((r) => setTimeout(r, 12000));
}
console.log(JSON.stringify(last, null, 1));
