/*
 * نشر صفحة الإصدار في مستودع Gisco (نفس مسار الملف الذي يقرؤه التطبيق).
 *   node out/publish-version-page.cjs           ← فحص فقط (قراءة الملف الحيّ)
 *   node out/publish-version-page.cjs push      ← رفع النسخة المحلية
 *   node out/publish-version-page.cjs verify    ← انتظار raw.githubusercontent أن يخدم الجديد
 * لايطبع قيمةَ المفتاح.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');

const OWNER = 'Desho2050';
const REPO = 'Gisco';
const PATH_ENCODED = 'abu%20badawy.html';
const LOCAL = '../play/version-page.html';
const RAW = 'https://raw.githubusercontent.com/' + OWNER + '/' + REPO + '/main/abu%20badawy.html';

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
  return { status: r.status, text, json: () => JSON.parse(text) };
}

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

function metas(html) {
  const pick = (name) => {
    const m = html.match(new RegExp('<meta[^>]+name="' + name + '"[^>]+content="([^"]*)"', 'i')) ||
      html.match(new RegExp('<meta[^>]+content="([^"]*)"[^>]+name="' + name + '"', 'i'));
    return m ? m[1] : null;
  };
  return { latest: pick('version-code'), min: pick('min-version-code'), name: pick('version') };
}

async function main() {
  const mode = process.argv[2] || 'read';

  if (mode === 'push') {
    const bytes = fs.readFileSync(LOCAL);
    const html = bytes.toString('utf8');
    console.log('محليًا:', bytes.length, 'بايتًا |', JSON.stringify(metas(html)));
    if (!metas(html).latest) throw new Error('الملف المحلي لا يحمل version-code — الرفض');
    const cur = await gh(`/repos/${OWNER}/${REPO}/contents/${PATH_ENCODED}?ref=main`);
    if (cur.status !== 200) throw new Error('قراءة HEAD فشلت: ' + cur.status + ' ' + cur.text.slice(0, 200));
    const sha = cur.json().sha;
    const put = await gh(`/repos/${OWNER}/${REPO}/contents/${PATH_ENCODED}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: 'بوابةُ التحديث: البناءُ المنشور 9 والحدُّ الأدنى 4 (1.2.0)',
        content: bytes.toString('base64'),
        sha,
        branch: 'main'
      })
    });
    console.log('PUT →', put.status);
    if (put.status !== 201) {
      console.log('-- WARNING: لم يُقبل الرفع:', put.text.slice(0, 300));
      return;
    }
    console.log('commit', put.json().commit.sha.slice(0, 7), '| file sha', put.json().content.sha.slice(0, 12));
  }

  const head = await gh(`/repos/${OWNER}/${REPO}/contents/${PATH_ENCODED}?ref=main`, {
    headers: { Accept: 'application/vnd.github.raw+json' }
  });
  console.log('HEAD  →', head.status, JSON.stringify(metas(head.text)));
  if (mode === 'verify') {
    for (let i = 0; i < 8; i++) {
      const r = await fetch(RAW + '?cb=' + Date.now(), { cache: 'no-store' });
      const html = await r.text();
      const m = metas(html);
      console.log('raw   →', r.status, JSON.stringify(m));
      if (m.latest === '9' && m.min === '4') {
        console.log('✓ التطبيق سيقرأ: الأعلى 9 · الحدُّ الأدنى 4 · الاسم ' + m.name);
        return;
      }
      await sleep(8000);
    }
    console.log('-- WARNING: raw ما زال يخدم النسخة القديمة؛ تُحدَّث النُّسخ缓存 في دقائق.');
  }
}

main().catch((e) => {
  console.error('خطأ:', e.message);
  process.exit(1);
});
