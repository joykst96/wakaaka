// 태그 가져오기: node apps/api/src/import-tags.ts <danbooru-tags.csv> [<영어 설명 csv>] [--force]
// 다시 돌려도 된다. 두 파일의 SHA-256이 마지막 가져오기와 같으면 건너뛴다(--force로 강제). 영어 CSV를 안 주면 영어 설명 없이 넣는다. DESIGN 6절 "태그 가져오기".

import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { createDb } from "./db/connect.ts";
import { migrateToLatest } from "./db/migrations.ts";
import { importTags } from "./services/tags.ts";

const url = process.env.DATABASE_URL;
const args = process.argv.slice(2);
const force = args.includes("--force");
const [file, enFile, ...rest] = args.filter((a) => a !== "--force");
if (!url || !file || rest.length > 0) {
  console.error("usage: DATABASE_URL=… node apps/api/src/import-tags.ts <csv> [<english csv>] [--force]");
  process.exit(1);
}
const db = createDb(url, { max: 2 });
try {
  await migrateToLatest(db);
  const t = performance.now();
  const r = await importTags(db, { fileName: basename(file), bytes: readFileSync(file), english: enFile ? readFileSync(enFile) : undefined, force });
  if (r.skipped) console.log(`skipped: same data version ${r.sha256.slice(0, 12)} (${r.rows} rows). --force to import again`);
  else {
    console.log(`imported ${r.rows} tags from ${basename(file)}${enFile ? ` + ${basename(enFile)}` : ""} (sha256 ${r.sha256.slice(0, 12)}) in ${((performance.now() - t) / 1000).toFixed(1)}s`);
    console.log(`columns: ${r.columns.join(", ")}${r.unknownColumns.length > 0 ? ` (ignored: ${r.unknownColumns.join(", ")})` : ""}`);
    console.log(`stats: ${JSON.stringify(r.stats)}`);
  }
} finally {
  await db.destroy();
}
