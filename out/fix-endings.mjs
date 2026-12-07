import { execSync } from "node:child_process";
import fs from "node:fs";

const files = execSync("git diff --name-only").toString().trim().split(/\r?\n/);
for (const f of files) {
  if (!fs.existsSync(f)) continue;
  let head;
  try {
    head = execSync("git show HEAD:" + f, { maxBuffer: 1e8 });
  } catch {
    console.log("untracked/new: " + f);
    continue;
  }
  const want = head.toString("latin1").includes("\r\n") ? "crlf" : "lf";
  let cur = fs.readFileSync(f, "latin1").replace(/\r\n/g, "\n");
  if (want === "crlf") cur = cur.replace(/\n/g, "\r\n");
  fs.writeFileSync(f, cur);
  console.log(want + "  " + f);
}
