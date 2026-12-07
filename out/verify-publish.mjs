import { execFileSync } from 'node:child_process';

const cred = execFileSync('git', ['credential', 'fill'], {
  input: 'protocol=https\nhost=github.com\nusername=Desho2050\n\n',
  encoding: 'utf8',
});
const token = /^password=(.*)$/m.exec(cred)?.[1]?.trim();
const H = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' };
const API = 'https://api.github.com/repos/Desho2050/abu-badawy-feed';
const RAW = 'https://raw.githubusercontent.com/Desho2050/abu-badawy-feed/main';
const PAGES = 'https://desho2050.github.io/abu-badawy-feed';

const started = Date.now();
let runId = null;
while (Date.now() - started < 240000) {
  const runs = await (await fetch(API + '/actions/workflows/publish.yml/runs?per_page=5', { headers: H })).json();
  const r = (runs.workflow_runs || []).find((x) => new Date(x.created_at).getTime() > started - 90000);
  if (r) {
    if (runId !== r.id) console.log('run ' + r.id + ' ' + r.name + ' triggered by ' + r.event);
    runId = r.id;
    if (r.status === 'completed') {
      console.log('conclusion=' + r.conclusion + ' updated=' + r.updated_at);
      break;
    }
    console.log('  status=' + r.status);
  } else console.log('  no dispatch run visible yet');
  await new Promise((s) => setTimeout(s, 10000));
}

const bust = '?cb=' + Date.now();
const idx = await (await fetch(PAGES + '/data/index.json' + bust)).json();
const sec = (idx.sections || []).find((s) => s.id === 'mobile_fixes');
console.log('index sections=' + (idx.sections || []).length);
console.log('mobile_fixes in index: ' + JSON.stringify(sec));
const file = await fetch(PAGES + '/data/sections/mobile_fixes.json' + bust);
console.log('section file HTTP ' + file.status + ' bytes=' + (await file.clone().text()).length);
if (file.ok) {
  const j = await file.json();
  const items = j.items || (Array.isArray(j) ? j : []);
  console.log('file keys=' + Object.keys(j).join(',') + ' items=' + items.length);
  for (const it of items) {
    const f = it.fields || {};
    const steps = String(f['الخطوات'] || f['العمل'] || f['الحل'] || f['الطريقة'] || '').split(/\s*(?:\||؛|;|¦)\s*/).filter((s) => s.length > 1);
    console.log('  ' + it.id + ' | steps=' + steps.length + ' | keys=' + Object.keys(f).join(',') + ' | cover=' + (it.image || 'none') + ' | link=' + (it.linkUrl || 'none'));
  }
}
const raw = await (await fetch(RAW + '/data/index.json?cb=' + Date.now())).json();
console.log('raw-index mobile_fixes: ' + JSON.stringify((raw.sections || []).find((s) => s.id === 'mobile_fixes')));
