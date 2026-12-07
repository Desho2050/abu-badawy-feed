import fs from "node:fs";
import { execSync } from "node:child_process";

const MANGLE = /[\u00C2\u00C3][\u0080-\u00BF]/;
const files = execSync("git ls-files supabase/sql README.md")
  .toString("utf8")
  .trim()
  .split(/\r?\n/)
  .filter((f) => fs.existsSync(f));

for (const f of files) {
  let s = fs.readFileSync(f).toString("utf8");
  let passes = 0;
  while (MANGLE.test(s) && passes < 4) {
    s = Buffer.from(s, "latin1").toString("utf8");
    passes++;
  }
  if (passes) fs.writeFileSync(f, Buffer.from(s, "utf8"));
  const after = fs.readFileSync(f).toString("utf8");
  const bad = MANGLE.test(after);
  const hasArabic = /[a-zA-Z]/.test(after) && /[\u0600-\u06FF]/.test(after);
  console.log(
    "passes=" + passes + (bad ? "  !! BAD" : "") + (hasArabic ? "" : "  !! NO-ARABIC") + "  " + f
  );
}
