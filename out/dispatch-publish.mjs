import { execFileSync } from 'node:child_process';

const cred = execFileSync('git', ['-c', 'credential.helperselector=manager', 'credential', 'fill'], {
  input: 'protocol=https\nhost=github.com\nusername=Desho2050\n\n',
  encoding: 'utf8',
});
const token = /^password=(.*)$/m.exec(cred)?.[1]?.trim();
if (!token) throw new Error('no token from credential fill');

const res = await fetch(
  'https://api.github.com/repos/Desho2050/abu-badawy-feed/actions/workflows/publish.yml/dispatches',
  {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ref: 'main' }),
  }
);
console.log('dispatch HTTP ' + res.status + ' tokenLen=' + token.length);
if (!res.ok) console.log((await res.text()).slice(0, 400));
