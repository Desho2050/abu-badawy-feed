/*
 * تشغيل publish.yml فورًا دون انتظار الجدولة، ثم قراءة الملف المولَّد من HEAD
 * ومن GitHub Pages. لايطبع قيمةَ المفتاح أبدًا.
 *   node out/dispatch-privacy.mjs            ← إرسال workflow_dispatch ومتابعة آخر run
 *   node out/dispatch-privacy.mjs check      ← قراءة فقط
 */
const { execFileSync } = require('child_process');
const crypto = require('crypto');

const OWNER = 'Desho2050';
const REPO = 'abu-badawy-feed';
const WORKFLOW = 'publish.yml';
const PAGES = 'https://desho2050.github.io/abu-badawy-feed/data/legal/privacy.json';
const EXPECTED_BODY_SHA = crypto
  .createHash('sha256')
  .update(JSON.parse(require('fs').readFileSync('data/legal/privacy.json', 'utf8')).body)
  .digest('hex');

function token() {
  const out = execFileSync('git', ['credential', 'fill'], {
    input: 'protocol=https\nhost=github.com\n\n',
    encoding: 'utf8'
  });
  const line = out.split('\n').find((l) => l.startsWith('password='));
  if (!line) throw new Error('لا مفتاح في credential fill');
  return line.slice('password='.length).trim();
}

async function gh(pathname, opts = {}) {
  const r = await fetch('https://api.github.com' + pathname, {
    ...opts,
    headers: {
      Authorization: 'Bearer ' + token(),
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(opts.headers || {})
    }
  });
  const text = await r.text();
  return { status: r.status, text };
}

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

async function main() {
  const mode = process.argv[2] || 'dispatch';

  if (mode === 'dispatch') {
    const d = await gh(`/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
      method: 'POST',
      body: JSON.stringify({ ref: 'main' })
    });
    console.log('dispatch →', d.status, d.text.slice(0, 200));
    if (d.status !== 204) return;
  }

  for (let i = 0; i < 12; i++) {
    const runs = await gh(
      `/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}/runs?per_page=1`
    );
    const run = JSON.parse(runs.text).workflow_runs?.[0];
    if (!run) {
      console.log('لا run بعد');
      return;
    }
    console.log(
      'run #' + run.run_number,
      run.status + '/' + run.conclusion,
      'head_sha=' + run.head_sha.slice(0, 7),
      'created=' + run.created_at
    );
    if (run.status === 'completed') {
      if (run.conclusion !== 'success') {
        console.log('-- WARNING: فشل النشر:', run.conclusion, run.html_url);
      }
      break;
    }
    await sleep(9000);
  }

  const head = await gh(
    `/repos/${OWNER}/${REPO}/contents/data/legal/privacy.json?ref=main`,
    { headers: { Accept: 'application/vnd.github.raw+json' } }
  );
  const json = JSON.parse(head.text);
  console.log('HEAD  →', head.status, 'updatedAt=' + json.updatedAt, 'title=' + json.title);
  const headSha = crypto.createHash('sha256').update(json.body).digest('hex');
  console.log('HEAD body sha256 ==', headSha.slice(0, 16), '| مطابق للمولَّد محليًا:', headSha === EXPECTED_BODY_SHA);

  for (let i = 0; i < 8; i++) {
    const r = await fetch(PAGES + '?cb=' + Date.now(), { cache: 'no-store' });
    const pageJson = await r.json().catch(() => null);
    if (!pageJson) {
      console.log('Pages →', r.status, 'استجابة غير JSON');
      return;
    }
    const pageSha = crypto.createHash('sha256').update(pageJson.body || '').digest('hex');
    const live = pageSha === EXPECTED_BODY_SHA;
    console.log(
      'Pages →', r.status, 'updatedAt=' + pageJson.updatedAt,
      'AdMob=' + /AdMob/.test(pageJson.body || ''),
      '| sha مطابقة:', live
    );
    if (live) return;
    await sleep(8000);
  }
  console.log('-- WARNING: المستودع تغيّر لكن Pages ما زالت تخدم نسخةً أقدم — كرّر المحاولة بعد دقيقة.');
}

main().catch((e) => {
  console.error('خطأ:', e.message);
  process.exit(1);
});
