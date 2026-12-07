import fs from "node:fs";

const D = "supabase/sql/";
const PAIRS = [
  ["almanac-sections.sql", "يوسّع قيدين، ويضيف", "يضيف"],
  ["calendar-section.sql", "يوسّع قيدين ويزكي", "يزكي"],
  ["code-channels-section.sql", "يوسّع قيد layout، وينشئ", "ينشئ"],
  ["code-channels-section.sql",
    "-- يوسّع قيد التخطيط ليشمل channels مع الأسماء كلها؛ والقوائم في الملفات الأربعة\n-- صارت نسخة واحدة، فلا يرتبط نجاح التشغيل بترتيب معيّن.",
    "-- لا قيدَ في هذه البذرة: قائمةُ layout في supabase-setup.sql فيها channels مع الأسماء\r\n-- كلها، فلا يترتب نجاحُ التشغيل على ترتيب الملفات."],
  ["daily-tasks-section.sql", "يوسّع قيدَ تخطيطٍ ويزكّي", "يزكّي"],
  ["election-campaigns-section.sql", "يوسّع القيد ويزكّي", "يزكّي"],
  ["exam-schedule-section.sql", "يوسّع القيد، ويزكّي", "يزكّي"],
  ["memorials-section.sql", "يوسّع قيدًا ويزكي", "يزكي"],
  ["mobile-fixes-section.sql", "تُوسّع قيد layout ليقبل 'fixes'، و", ""],
  ["my-apps-section.sql", "يوسّع قيد layout، ويزكي", "يزكي"],
  ["quran-download-section.sql", "يوسّع القيد ويزكّي", "يزكّي"],
  ["results-section.sql", "يوسّع قيدًا، وينشئ", "ينشئ"],
  ["sahihayn-section.sql", "يوسّع القيد ويزكّي", "يزكّي"],
  ["today-matches-section.sql", "يوسّع القيد ويزكّي", "يزكّي"],
  ["trains-section.sql", "يوسّع قيدًا ويزكي", "يزكي"],
];

for (const [f, oldS, newS] of PAIRS) {
  const p = D + f;
  const t = fs.readFileSync(p, "utf8");
  const n = t.split(oldS).length - 1;
  if (n !== 1) {
    console.log("-- WARNING: " + f + " found " + n + " copies of the stale phrase");
    continue;
  }
  fs.writeFileSync(p, Buffer.from(t.split(oldS).join(newS), "utf8"));
  console.log("reworded: " + f);
}
