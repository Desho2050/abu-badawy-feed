import { execFileSync } from 'node:child_process';

const out = execFileSync('git', ['-c', 'credential.helperselector=manager', 'credential', 'fill'], {
  input: 'protocol=https\nhost=github.com\nusername=Desho2050\n\n',
  encoding: 'utf8',
});
const token = /^password=(.*)$/m.exec(out)?.[1]?.trim();
if (!token) throw new Error('no token');
const H = { 'Authorization': 'Bearer ' + token, 'Accept': 'application/vnd.github+json', 'User-Agent': 'qoder-check' };
const API = 'https://api.github.com/repos/Desho2050/abu-badawy-feed';

const deadline = Date.now() + 200000;
for (;;) {
  const runs = await (await fetch(API + '/actions/runs?per_page=1', { headers: H })).json();
  const r = runs.workflow_runs[0];
  if (r && r.status === 'completed') {
    console.log(JSON.stringify({ name: r.name, head_sha: r.head_sha.slice(0, 7), conclusion: r.conclusion, started: r.run_started_at, url: r.html_url }));
    break;
  }
  if (Date.now() > deadline) { console.log('timeout: ' + JSON.stringify({ status: r && r.status })); break; }
  await new Promise((x) => setTimeout(x, 10000));
}
