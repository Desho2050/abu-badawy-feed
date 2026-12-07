#!/usr/bin/env node
/* sync-jobs.mjs — يجلب فرص العمل من WUZZUF (أكبر لوحة توظيف مصرية) ويكتبها
   في جدول items (قسم jobs). WUZZUF ينشر خلاصة RSS غنية بالحقول (الجهة، الراتب،
   الخبرة، الموقع، النوع، الفئة، career level، متطلبات). لا يُنقل متن الإعلان
   كاملًا: بطاقة عنوان ووصف مختصر واسم مصدر ورابط «التقديم».

   node .github/scripts/sync-jobs.mjs                  # جلب وكتابة
   node .github/scripts/sync-jobs.mjs --dry-run        # طباعة فقط
   node .github/scripts/sync-jobs.mjs --limit=50      # حد أقصى 50 فرصة

   لا يكتب الملفات مباشرة: publish.mjs يولّد data/sections/jobs.json من القاعدة.
   الملكية: ما يكتبه هذا السكريبت يبدأ slug بـ rss-، والعناصر الأخرى يدوية. */

import { createHash } from 'node:crypto';

const squeeze = (value) => String(value ?? '').replace(/[\s\p{Cc}\p{Cf}]/gu, '');

const RAW_URL = squeeze(process.env.SUPABASE_URL);
const SUPABASE_URL = RAW_URL ? new URL(RAW_URL).origin : '';
const SERVICE_KEY = squeeze(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);

const ARGS = process.argv.slice(2);
const DRY = ARGS.includes('--dry-run');
const LIMIT_ARG = ARGS.find((a) => a.startsWith('--limit='));
const MAX_ITEMS = LIMIT_ARG ? parseInt(LIMIT_ARG.split('=')[1], 10) : 60;

const UA = 'AbuBadawyVillageApp/1.0 (content sync; GitHub Desho2050)';
const FEED_TIMEOUT = 30000;
const WUZZUF_FEED = 'https://wuzzuf.net/feeds/all-jobs.xml';
const WUZZUF_NAME = 'WUZZUF';

const NOW = Date.now();
const MAX_AGE_HOURS = 72;

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…',
  mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”',
  copy: '©', reg: '®', trade: '™', deg: '°', times: '×', middot: '·',
  bull: '•', laquo: '«', raquo: '»'
};

function safeCodePoint(code) {
  if (!Number.isInteger(code) || code < 0 || code > 0x10ffff) return '';
  try { return String.fromCodePoint(code); } catch { return ''; }
}

function decodeEntities(text) {
  return String(text || '')
    .replace(/&#x([0-9a-f]+);/gi, (m, hex) => safeCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (m, dec) => safeCodePoint(Number(dec)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
}

function stripTags(text) {
  const unwrapped = String(text || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return decodeEntities(unwrapped.replace(/<[^>]*>/g, ' '));
}

function flat(value, max) {
  const text = stripTags(value).replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
  return text.length > max ? text.slice(0, max - 1).trimEnd() : text;
}

function httpsUrl(value) {
  const raw = squeeze(decodeEntities(String(value || '').replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1').trim()));
  if (!raw || /^data:/i.test(raw)) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return null;
    url.pathname = url.pathname.replace(/\/{2,}/g, '/');
    return url.href;
  } catch { return null; }
}

function plainLink(value) {
  const url = httpsUrl(value);
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const tracking = /^(utm_|ga_|gs_(?:src|em)|gsource|source|traffic_source|at_medium|at_campaign|fbclid|ref|cmp|int|share)/i;
    for (const key of [...parsed.searchParams.keys()]) if (tracking.test(key)) parsed.searchParams.delete(key);
    return parsed.href;
  } catch { return url; }
}

function blockField(block, names) {
  for (const name of names) {
    const paired = block.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '\\s*>', 'i'));
    if (paired) return paired[1];
    const self = block.match(new RegExp('<' + name + '\\s+[^>]*(?:url|href)="([^"]+)"', 'i'));
    if (self) return self[1];
  }
  return '';
}

function parseDate(value) {
  const raw = String(value || '').replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1').trim();
  const time = Date.parse(raw);
  if (!Number.isNaN(time)) return new Date(time).toISOString();
  return null;
}

function slugFor(link) {
  return 'rss-' + createHash('sha1').update(link).digest('hex').slice(0, 12);
}

/* ── تحليل RSS ────────────────────────────────────────────────────────────── */

function parseFeed(text) {
  const items = [];
  const chunks = String(text || '').match(/<(item|entry)[\s>][\s\S]*?<\/(?:item|entry)>/gi) || [];
  for (const block of chunks) {
    const link = plainLink(blockField(block, ['link', 'guid']));
    const title = flat(blockField(block, ['title']), 200);
    const publishedAt = parseDate(blockField(block, ['pubDate', 'published', 'updated']));
    if (!title || !link || !publishedAt) continue;
    if (NOW - Date.parse(publishedAt) > MAX_AGE_HOURS * 3600000) continue;

    const company = flat(blockField(block, ['source']), 120);
    const companyLogo = httpsUrl(blockField(block, ['source_logo']));
    const salary = flat(blockField(block, ['salary']), 120);
    const experience = flat(blockField(block, ['experience']), 60);
    const vacancies = flat(blockField(block, ['vacancies']), 40);
    const roles = flat(blockField(block, ['roles']), 80);
    const careerLevel = flat(blockField(block, ['career_level']), 60);
    const jobType = flat(blockField(block, ['job_type']), 40);
    const area = flat(blockField(block, ['area']), 80);
    const jobReq = flat(blockField(block, ['job_requirements']), 500);
    const rawDesc = blockField(block, ['description', 'content:encoded', 'content', 'summary']);
    const description = flat(rawDesc, 500);

    // Build subtitle: company + location
    const subtitleParts = [company, area].filter(Boolean);
    const subtitle = subtitleParts.join(' — ') || null;

    // Build body: description summary
    const body = description || title;

    // Build fields for jobs section
    const fields = {};
    if (company) fields['الجهة'] = company;
    if (roles) fields['المجال'] = roles;
    if (area) fields['الموقع'] = area;
    if (jobType) fields['النوع'] = jobType;
    if (salary) fields['الراتب'] = salary.replace(/^Salary:\s*/i, '');
    if (experience) fields['الخبرة'] = experience;
    if (vacancies) fields['عدد المطلوب'] = vacancies;
    if (jobReq) fields['التقديم'] = jobReq.slice(0, 300);

    items.push({
      section: 'jobs',
      sourceName: WUZZUF_NAME,
      sourceKey: WUZZUF_NAME,
      title,
      summary: description.slice(0, 240) || title,
      body,
      image: companyLogo,
      link,
      publishedAt,
      category: roles || 'وظائف',
      fields,
      company,
      area,
      jobType
    });

    if (items.length >= MAX_ITEMS) break;
  }
  return items;
}

/* ── Supabase ─────────────────────────────────────────────────────────────── */

async function rest(table, params, init = {}) {
  const url = new URL(SUPABASE_URL + '/rest/v1/' + table);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  const res = await fetch(url, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: 'Bearer ' + SERVICE_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(init.headers || {})
    },
    signal: AbortSignal.timeout(45000)
  });
  const text = await res.text();
  if (!res.ok) throw new Error(table + ' → HTTP ' + res.status + ': ' + text.slice(0, 300));
  return text ? JSON.parse(text) : null;
}

async function fetchText(url, timeout = FEED_TIMEOUT) {
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(timeout),
    headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html, */*' }
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.text();
}

async function fetchFeed(url) {
  try {
    return await fetchText(url, FEED_TIMEOUT);
  } catch (first) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    try {
      return await fetchText(url, FEED_TIMEOUT);
    } catch {
      throw first;
    }
  }
}

function rowFor(item) {
  const summary = item.summary || item.body;
  const row = {
    slug: slugFor(item.link),
    section_id: 'jobs',
    title: item.title,
    subtitle: summary || null,
    body: '<p>' + escapeHtml(item.body || summary) + '</p>',
    image: item.image,
    image_credit: item.image ? 'شعار ' + item.company : null,
    link: item.link,
    source_name: item.sourceName,
    source_url: item.link,
    tags: item.category ? [item.category] : [],
    fields: item.fields,
    breaking: false,
    status: 'published',
    event_date: null,
    published_at: item.publishedAt,
    sort_order: 0
  };
  return row;
}

function escapeHtml(text) {
  return String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function writeSection(rows) {
  const existing = await rest('items', {
    select: 'id,slug,status',
    section_id: 'eq.jobs',
    order: 'slug.asc,updated_at.desc',
    limit: '1000'
  });
  const bySlug = new Map();
  const duplicates = [];
  for (const row of existing || []) {
    if (!row.slug || !row.slug.startsWith('rss-')) continue;
    if (bySlug.has(row.slug)) duplicates.push(row.id);
    else bySlug.set(row.slug, row);
  }

  const inserts = [];
  const updates = [];
  let skipped = 0;
  for (const row of rows) {
    const hit = bySlug.get(row.slug);
    if (!hit) {
      inserts.push(row);
      continue;
    }
    if (hit.status === 'archived') {
      skipped += 1;
      continue;
    }
    const { section_id: _drop, breaking: _breaking, ...patch } = row;
    updates.push({ id: hit.id, patch });
  }

  if (!DRY && inserts.length) {
    await rest('items', {}, {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(inserts)
    });
  }
  for (const update of updates) {
    if (DRY) continue;
    await rest('items', { id: 'eq.' + update.id }, { method: 'PATCH', body: JSON.stringify(update.patch) });
  }
  console.log((DRY ? '[dry-run] ' : '') + 'jobs ← جديد ' + inserts.length + '، محدَّث ' + updates.length +
    '، متجاهَل لأرشيف المدير ' + skipped);

  if (duplicates.length) {
    if (!DRY) {
      await rest('items', { id: 'in.(' + duplicates.join(',') + ')' }, {
        method: 'DELETE',
        headers: { Prefer: 'return=minimal' }
      });
    }
    console.log('  dedupe: ' + duplicates.length + ' مكرّرًا (نفس الslug) حُذف');
  }

  /* التقليم: تبقى أحدث KEEP_PER_SECTION بطاقة آلية فقط */
  const KEEP_PER_SECTION = 80;
  const fresh = await rest('items', {
    select: 'id,slug',
    section_id: 'eq.jobs',
    order: 'published_at.desc',
    limit: '1000'
  });
  const auto = (fresh || []).filter((row) => row.slug && row.slug.startsWith('rss-'));
  const stale = auto.slice(KEEP_PER_SECTION).map((row) => row.id);
  if (stale.length) {
    if (!DRY) {
      await rest('items', { id: 'in.(' + stale.join(',') + ')' }, {
        method: 'DELETE',
        headers: { Prefer: 'return=minimal' }
      });
    }
    console.log('  prune: ' + stale.length + ' عنصرًا آليًا خارج أحدث ' + KEEP_PER_SECTION);
  }
}

/* ── التشغيل ──────────────────────────────────────────────────────────────── */

if (!SUPABASE_URL || !SERVICE_KEY) {
  if (DRY) {
    console.log('-- NOTICE: بلا مفاتيح Supabase — لا قراءة لـ link_previews ولا كتابة في القاعدة.');
  } else {
    console.error('\n-- ERROR: ناقص: SUPABASE_URL / SUPABASE_SERVICE_KEY\n');
    process.exit(1);
  }
}

try {
  const text = await fetchFeed(WUZZUF_FEED);
  const items = parseFeed(text);
  if (!items.length) throw new Error('لا فرص في الخلاصة');
  console.log('✓ WUZZUF ' + String(items.length).padStart(3) + ' فرصة عمل');

  const rows = items.map(rowFor);
  await writeSection(rows);
  console.log('\n✅ Sync complete: ' + rows.length + ' opportunities from WUZZUF');
} catch (error) {
  console.error('-- ERROR: ' + error.message);
  process.exit(1);
}
