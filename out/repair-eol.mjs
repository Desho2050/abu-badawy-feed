import { execSync } from "node:child_process";
import fs from "node:fs";

const MANGLE = /[\u00C2\u00C3][\u0080-\u00BF]/;
const tracked = execSync("git ls-files supabase/sql README.md")
  .toString("utf8")
  .trim()
  .split(/\r?\n/)
  .filter(Boolean);

for (const f of tracked) {
  if (!fs.existsSync(f)) continue;
  let s = fs.readFileSync(f).toString("utf8");
  const wasMangled = MANGLE.test(s);
  if (wasMangled) s = Buffer.from(s, "latin1").toString("utf8");

  const head = execSync("git show HEAD:" + f, { maxBuffer: 1e8 }).toString("utf8");
  const lf = (head.match(/\n/g) || []).length;
  const crlf = (head.match(/\r\n/g) || []).length;
  const want = crlf > lf / 2 ? "\r\n" : "\n";
  s = s.replace(/\r\n/g, "\n").replace(/\n/g, want);

  fs.writeFileSync(f, Buffer.from(s, "utf8"));
  const still = MANGLE.test(fs.readFileSync(f).toString("utf8"));
  console.log(
    (wasMangled ? "de-mangled" : "kept") +
      "  eol=" + (want === "\r\n" ? "crlf" : "lf") +
      (still ? "  !! STILL MANGLED" : "") +
      "  " + f
  );
}
