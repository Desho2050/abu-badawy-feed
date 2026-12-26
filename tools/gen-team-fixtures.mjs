#!/usr/bin/env node
/*
 * مباريات الفرق المصرية من ESPN Core — مولِّدٌ واحدٌ بلا اعتماديات.
 *
 *   node tools/gen-team-fixtures.mjs [--max-age=21600] [--out-dir=data/matches]
 *
 * يستطلع teams/{id}/events?limit=100 ثم يحلّ مراجع status/team/score/venue/league
 * ويكتب حدثًا متوافقًا مع محلّل scoreboard الحالي. لا مسارَ egy.1 هنا: ذلك اسم
 * جدول ويكيبيديا المنشور محليًّا، وليس بوابةً حيّةً متاحة.
 *
 * الملفُّ canon هنا لأن مستودع التغذية هو ما يشغّل Actions. و أدوات المشروع
 * تستدعيه عبر tools/gen-team-fixtures.mjs فلا نسختان تتباعدان.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_OUT = path.join(WEB, 'data', 'matches');
const CORE = 'https://sports.core.api.espn.com/v2/sports/soccer/';
const CORE_HOST = 'sports.core.api.espn.com';
const FIXTURE_FILE = 'team-fixtures.json';
const UA = 'abu-badawy-feed/1.0 (Egypt team fixtures generator)';
const CAIRO = 'Africa/Cairo';
const RECENT_HOURS = 36;
const FIXTURE_NOTE = 'مواعيد منتخب مصر والأهلي والزمالك من ESPN Core؛ '
  + 'egy.1 يبقى اسم ملف ترتيب ويكيبيديا المنشور، لا مسار ESPN حيّ.';

export const FIXTURE_TEAMS = Object.freeze([
  { id: '2620', slug: 'team.2620', arName: 'منتخب مصر' },
  { id: '10207', slug: 'team.10207', arName: 'الأهلي' },
  { id: '8392', slug: 'team.8392', arName: 'الزمالك' }
]);

export const FIXTURE_TEAM_AR = Object.freeze({
  'Egypt': 'مصر', 'EGY': 'مصر',
  'Al Ahly': 'الأهلي', 'AHL': 'الأهلي',
  'Zamalek': 'الزمالك', 'ZAM': 'الزمالك',
  'Angola': 'أنغولا', 'ANG': 'أنغولا',
  'CD Primeiro de Agosto': 'بريمويرو دي أغوستو', 'CPA': 'بريمويرو دي أغوستو',
  'Club Africain': 'النادي الإفريقي', 'AFR': 'النادي الإفريقي',
  'Raja Casablanca': 'الرجاء الرياضي', 'RAJA': 'الرجاء الرياضي'
});

const LEAGUE_AR = Object.freeze({
  'caf.nations_qual': 'تصفيات كأس الأمم الأفريقية',
  'caf.nations': 'كأس الأمم الأفريقية',
  'caf.confed': 'كأس الكونفدرالية الأفريقية',
  'caf.champions': 'دوري أبطال أفريقيا',
  'caf.super_cup': 'كأس السوبر الأفريقي',
  'fifa.world': 'كأس العالم',
  'fifa.friendly': 'مباراة دولية ودية',
  'club.friendly': 'مباراة ودية للأندية'
});

const VENUE_AR = Object.freeze({
  'cairo international stadium': 'استاد القاهرة الدولي',
  'borg el arab stadium': 'ستاد برج العرب',
  'al salam stadium': 'ستاد السلام',
  'cairo military academy stadium': 'ستاد أكاديمية الشرطة بالقاهرة',
  'mohamed v stadium': 'ملعب محمد الخامس',
  'uhuru stadium': 'ملعب أهورو'
});

const COUNTRY_AR = Object.freeze({
  Egypt: 'مصر', EGY: 'مصر', Angola: 'أنغولا', ANG: 'أنغولا',
  Morocco: 'المغرب', Tanzania: 'تنزانيا'
});
const CITY_AR = Object.freeze({
  Cairo: 'القاهرة', Alexandria: 'الإسكندرية', Luanda: 'لواندا', Casablanca: 'الدار البيضاء'
});

export const FIXTURE_COMPETITIONS = Object.freeze(FIXTURE_TEAMS.map((team) => ({
  slug: team.slug,
  arName: team.arName,
  group: 'egypt',
  live: false,
  feedUrl: 'data/matches/' + FIXTURE_FILE,
  teamId: team.id,
  sourceName: 'ESPN Core — مباريات الفرق',
  sourceUrl: CORE + 'teams/' + team.id + '/events?limit=100'
})));

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function writeJson(file, value) {
  const temp = file + '.tmp';
  writeFileSync(temp, JSON.stringify(value, null, 2) + '\n', 'utf8');
  renameSync(temp, file);
}

function arabicDigits(value) {
  return String(value).replace(/[0-9]/g, (digit) => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]);
}

function httpsRef(raw) {
  const ref = typeof raw === 'string' ? raw : raw && raw.$ref;
  if (!ref) throw new Error('مرجع ESPN ناقص');
  const url = new URL(ref);
  url.protocol = 'https:';
  if (url.hostname !== CORE_HOST || !url.pathname.startsWith('/v2/sports/soccer/')) {
    throw new Error('مرجع خارج ESPN Core: ' + url.hostname + url.pathname);
  }
  return url.href;
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': UA },
    signal: AbortSignal.timeout(30_000)
  });
  if (!response.ok) throw new Error('HTTP ' + response.status + ' على ' + url);
  return response.json();
}

function resolver(fetch = fetchJson) {
  const cache = new Map();
  return async function resolve(raw) {
    if (!raw || Array.isArray(raw) || typeof raw !== 'object' || !raw.$ref) return raw;
    const url = httpsRef(raw);
    if (!cache.has(url)) cache.set(url, fetch(url));
    return cache.get(url);
  };
}

function stateOf(status) {
  const raw = String(status?.type?.state || '').toLowerCase();
  if (!['pre', 'in', 'post'].includes(raw)) throw new Error('حالة ESPN غير معروفة: ' + raw);
  return raw;
}

function statusArabic(state, type, timeValid) {
  const name = String(type?.name || '').toUpperCase();
  if (/POSTPONED/.test(name)) return 'مؤجلة';
  if (/DELAYED/.test(name)) return 'متأجلة';
  if (/CANCELED|CANCELLED|ABANDONED/.test(name)) return 'ملغاة';
  if (state === 'pre') return timeValid === false ? 'الموعد غير مؤكد' : 'لم تبدأ';
  if (state === 'post') {
    if (/PEN|SHOOTOUT/.test(name)) return 'انتهت بركلات الترجيح';
    if (/EXTRA|OVERTIME|AET/.test(name)) return 'انتهت بعد الوقت الإضافي';
    return 'انتهت';
  }
  if (/HALF/.test(name) && !/FULL/.test(name)) return 'بين الشوطين';
  return 'جارية';
}

function ownValue(map, key) {
  return key && Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
}

function teamArabicKey(name, abbreviation, teams) {
  return ownValue(teams, name) || (abbreviation ? ownValue(teams, abbreviation) : null) ||
    ownValue(FIXTURE_TEAM_AR, name) || (abbreviation ? ownValue(FIXTURE_TEAM_AR, abbreviation) : null);
}

function isRecent(date, now) {
  return date.getTime() >= now.getTime() - RECENT_HOURS * 3_600_000;
}

function fixtureDate(date) {
  const dateAr = new Intl.DateTimeFormat('ar-EG-u-nu-arab', {
    timeZone: CAIRO, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  }).format(date);
  const kickoffAr = new Intl.DateTimeFormat('ar-EG-u-nu-arab', {
    timeZone: CAIRO, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    hour: 'numeric', minute: '2-digit'
  }).format(date) + ' بتوقيت القاهرة';
  return { dateAr, kickoffAr };
}

async function eventFor(raw, resolve, teams, now) {
  const event = await resolve(raw);
  if (!event?.id || !event.date) throw new Error('حدثٌ بلا معرّفٍ أو تاريخ');
  const kickoff = new Date(event.date);
  if (!Number.isFinite(kickoff.getTime())) throw new Error('تاريخ حدثٍ غير صالح: ' + event.date);
  if (!isRecent(kickoff, now)) return null;

  const competition = Array.isArray(event.competitions) ? event.competitions[0] : null;
  if (!competition) throw new Error('حدثٌ بلا competitions: ' + event.id);
  const status = await resolve(competition.status);
  if (!status?.type) throw new Error('حدثٌ بلا status.type: ' + event.id);
  const state = stateOf(status);
  const timeValid = competition.timeValid !== false;
  const label = statusArabic(state, status.type, timeValid);
  const league = await resolve(event.league);
  const slug = String(league?.slug || '');
  const arName = LEAGUE_AR[slug];
  if (!arName) throw new Error('لا اسم عربي منشور للمسابقة «' + slug + '» — أضفها إلى LEAGUE_AR أولًا.');

  const rawCompetitors = Array.isArray(competition.competitors) ? competition.competitors : [];
  if (rawCompetitors.length !== 2) throw new Error('حدثٌ بلا طرفين: ' + event.id);
  const resolvedSides = await Promise.all(rawCompetitors.map(async (side) => {
    const team = await resolve(side.team);
    const score = await resolve(side.score);
    const name = String(team?.displayName || '');
    const abbreviation = team?.abbreviation ? String(team.abbreviation) : null;
    if (!name) throw new Error('فريقٌ بلا displayName في ' + event.id);
    if (!teamArabicKey(name, abbreviation, teams)) {
      throw new Error('لا اسم عربي منشور للفريق «' + name + '» (' + (abbreviation || 'بلا اختصار') + ').');
    }
    const scoreValue = score?.displayValue ?? score?.value;
    const scoreText = state === 'pre' || scoreValue == null ? null : String(scoreValue);
    if (scoreText !== null && !/^\d+$/.test(scoreText)) {
      throw new Error('نتيجة غير عددية في ' + event.id + ': ' + scoreText);
    }
    const logo = typeof team.logo === 'string' ? team.logo :
      (Array.isArray(team.logos) ? team.logos[0]?.href : team.logo?.href) || null;
    return {
      id: team.id == null ? null : String(team.id),
      homeAway: String(side.homeAway || ''),
      winner: state === 'post' && side.winner === true,
      score: scoreText,
      scoreAr: scoreText === null ? null : arabicDigits(scoreText),
      team: {
        id: team.id == null ? null : String(team.id),
        displayName: name,
        shortDisplayName: String(team.shortDisplayName || name),
        abbreviation,
        logo
      }
    };
  }));
  const home = resolvedSides.find((side) => side.homeAway === 'home');
  const away = resolvedSides.find((side) => side.homeAway === 'away');
  if (!home || !away) throw new Error('طرفا الحدث ليسا home/away: ' + event.id);

  const venue = await resolve(Array.isArray(event.venues) ? event.venues[0] : null);
  let venueJson = null;
  if (venue) {
    const sourceName = String(venue.fullName || '');
    const fullNameAr = VENUE_AR[sourceName.toLowerCase()];
    if (!fullNameAr) throw new Error('لا اسم عربي منشور للملعب «' + sourceName + '».');
    const city = String(venue.address?.city || '');
    const country = String(venue.address?.country || '');
    venueJson = {
      fullName: sourceName,
      fullNameAr,
      address: {
        // العنوانُ التفصيليُّ اختياري: اسمُ الملعب معرَّبٌ إلزامًا، والمجهولُ يُترك لا يُترجم آليًّا.
        city: CITY_AR[city] || null,
        country: COUNTRY_AR[country] || null
      }
    };
  }

  const { dateAr, kickoffAr } = fixtureDate(kickoff);
  return {
    id: String(event.id),
    date: event.date,
    dateAr,
    kickoffAr,
    timeValid,
    name: String(event.name || ''),
    league: { slug, name: String(league.name || slug), arName },
    status: {
      clock: Number.isFinite(status.clock) ? status.clock : 0,
      addedClock: Number.isFinite(status.addedClock) ? status.addedClock : 0,
      displayClock: status.displayClock == null ? null : String(status.displayClock),
      period: Number.isFinite(status.period) ? status.period : 0,
      type: {
        id: status.type.id == null ? null : String(status.type.id),
        name: String(status.type.name || ''),
        state,
        completed: status.type.completed === true,
        description: label,
        sourceDescription: String(status.type.description || ''),
        detail: label,
        shortDetail: label
      }
    },
    competitions: [{ id: String(competition.id || event.id), timeValid, competitors: [home, away], venue: venueJson }]
  };
}

/** يحلّ القوائمَ والمراجع؛ النافذة آخر ٣٦ ساعة + كل موعدٍ قادم، بلا اختلاق نتائج. */
export async function buildTeamFixtures({ now = new Date(), fetch = fetchJson, teams = {} } = {}) {
  const resolve = resolver(fetch);
  const listings = await Promise.all(FIXTURE_TEAMS.map((team) =>
    fetch(CORE + 'teams/' + team.id + '/events?limit=100')));
  const eventRefs = [
    ...new Map(
      listings.flatMap((listing) =>
        (Array.isArray(listing.items) ? listing.items : []).map((item) => {
          const ref = httpsRef(item);
          return [ref, item];
        })
      )
    ).values()
  ];
  if (!eventRefs.length) throw new Error('ESPN Core لم يُرجع أي حدث للفرق المطلوبة');

  const byId = new Map();
  for (const ref of eventRefs) {
    const parsed = await eventFor(ref, resolve, teams, now);
    if (parsed) byId.set(parsed.id, parsed);
  }
  const events = [...byId.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (!events.length) throw new Error('لا حدث حديثٍ أو قادم بعد حلّ مراجع ESPN Core');

  const observed = [];
  for (const event of events) {
    for (const side of event.competitions[0].competitors) {
      if (!observed.some((team) => team.id === side.team.id && team.displayName === side.team.displayName)) {
        observed.push(side.team);
      }
    }
  }
  const generatedAt = now.toISOString();
  const coverage = Object.fromEntries(FIXTURE_TEAMS.map((team) => {
    const own = events.filter((event) => event.competitions[0].competitors.some((side) => side.team.id === team.id));
    return [team.id, {
      arName: team.arName,
      events: own.length,
      upcoming: own.filter((event) => event.status.type.state === 'pre' && new Date(event.date) >= now).length,
      recentResults: own.filter((event) => event.status.type.state === 'post').length
    }];
  }));
  return {
    schemaVersion: 1,
    generatedAt,
    updatedAt: generatedAt,
    timezone: CAIRO,
    source: {
      name: 'ESPN Core',
      url: CORE + 'teams/{id}/events?limit=100',
      teams: FIXTURE_TEAMS
    },
    note: 'مواعيد الفرق القادمة وآخر نتائجها من ESPN Core بعد حلّ المراجع. غياب موعدٍ قادمٍ '
      + 'لأحد الفرق لا يعني أن الموسم توقف؛ النتيجةُ المنتهية إن وُجدت تبقى منسوبةً بحالتها.',
    coverage,
    observedTeams: observed,
    events
  };
}

/** يُدرج مداخل الفرق الثلاثة قبل جدول egy.1 ويحفظ الجدول كما هو. */
export function applyFixtureCatalog(catalog, generatedAt) {
  const targetSlugs = new Set(FIXTURE_COMPETITIONS.map((competition) => competition.slug));
  const targetIds = new Set(FIXTURE_TEAMS.map((team) => team.id));
  const comps = (catalog.competitions || []).filter((competition) =>
    !targetSlugs.has(competition.slug) && !targetIds.has(String(competition.teamId || '')));
  const tableIndex = comps.findIndex((competition) => competition.slug === 'egy.1');
  comps.splice(tableIndex < 0 ? comps.length : tableIndex, 0, ...FIXTURE_COMPETITIONS);
  return {
    ...catalog,
    schemaVersion: 1,
    generatedAt,
    updatedAt: generatedAt,
    attribution: {
      ...(catalog.attribution || {}),
      fixtures: { name: 'ESPN Core', url: CORE + 'teams/{id}/events?limit=100', generatedAt }
    },
    // التحديثُ كلَّ ست ساعات لا يكدّس الجملة نفسَها في الكتالوج.
    note: [String(catalog.note || '').split(FIXTURE_NOTE).join('').trim(), FIXTURE_NOTE]
      .filter(Boolean).join(' '),
    competitions: comps
  };
}

/** يضيف أسماء الفرق والاختصارات؛ الاسم المجهول يفشل التوليد بدل أن يظهر لاتينيًّا. */
export function applyFixtureTeams(teamsFile, payload, generatedAt = payload.generatedAt) {
  const teams = { ...(teamsFile.teams || {}) };
  for (const team of payload.observedTeams) {
    const ar = teams[team.displayName] || (team.abbreviation ? teams[team.abbreviation] : null) ||
      teamArabicKey(team.displayName, team.abbreviation, teams);
    if (!ar) throw new Error('لا اسم عربي منشور للفريق «' + team.displayName + '».');
    teams[team.displayName] = ar;
    if (team.abbreviation) teams[team.abbreviation] = ar;
  }
  return { ...teamsFile, schemaVersion: 1, generatedAt, teams };
}

function arg(name, fallback) {
  const prefix = '--' + name + '=';
  const inline = process.argv.find((value) => value.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);
  const index = process.argv.indexOf('--' + name);
  return index === -1 ? fallback : process.argv[index + 1];
}

function fixtureReady(outDir, maxAgeSec) {
  if (!maxAgeSec) return false;
  const fixtureFile = path.join(outDir, FIXTURE_FILE);
  const catalogFile = path.join(outDir, 'catalog.json');
  const teamsFile = path.join(outDir, 'teams.json');
  if (![fixtureFile, catalogFile, teamsFile].every(existsSync)) return false;
  try {
    const fixture = readJson(fixtureFile);
    const ageSec = (Date.now() - Date.parse(fixture.generatedAt)) / 1000;
    if (!Number.isFinite(ageSec) || ageSec < 0 || ageSec > maxAgeSec || !Array.isArray(fixture.events) || !fixture.events.length) return false;
    const catalog = readJson(catalogFile);
    if (!FIXTURE_COMPETITIONS.every((wanted) => catalog.competitions?.some((competition) =>
      competition.slug === wanted.slug && String(competition.teamId) === wanted.teamId))) return false;
    const teams = readJson(teamsFile).teams || {};
    return fixture.events.every((event) => event.competitions?.[0]?.competitors?.every((side) =>
      teams[side.team.displayName] || (side.team.abbreviation && teams[side.team.abbreviation])));
  } catch {
    return false;
  }
}

export async function main() {
  const outDir = path.resolve(arg('out-dir', DEFAULT_OUT));
  const maxAgeSec = Math.max(0, Number(arg('max-age', '0')) || 0);
  mkdirSync(outDir, { recursive: true });
  if (fixtureReady(outDir, maxAgeSec)) {
    console.log('team-fixtures: الملف حديث — لا حاجة إلى استطلاع ESPN Core.');
    return;
  }
  const catalog = readJson(path.join(outDir, 'catalog.json'));
  const teamsFile = readJson(path.join(outDir, 'teams.json'));
  const payload = await buildTeamFixtures({ teams: teamsFile.teams || {} });
  const nextCatalog = applyFixtureCatalog(catalog, payload.generatedAt);
  const nextTeams = applyFixtureTeams(teamsFile, payload);
  writeJson(path.join(outDir, FIXTURE_FILE), payload);
  writeJson(path.join(outDir, 'catalog.json'), nextCatalog);
  writeJson(path.join(outDir, 'teams.json'), nextTeams);
  const upcoming = Object.values(payload.coverage).reduce((sum, team) => sum + team.upcoming, 0);
  console.log('team-fixtures: ' + payload.events.length + ' حدثًا، منها ' + upcoming + ' موعدًا قادمًا.');
  for (const team of FIXTURE_TEAMS) {
    const coverage = payload.coverage[team.id];
    console.log('-- ' + team.arName + ': ' + coverage.upcoming + ' قادم، ' + coverage.recentResults + ' نتيجة حديثة.');
  }
  console.log('كتبت ' + path.join(outDir, FIXTURE_FILE) + ' وحدّثت catalog.json وteams.json.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => { console.error('فشل مولِّد مباريات الفرق: ' + error.message); process.exitCode = 1; });
}
