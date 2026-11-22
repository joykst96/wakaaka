// 테마 파일 검사: node fixtures/tools/outfits/check.ts <themes/NN-slug.txt> [견본 수=15] [견본 seed=1]
//   모든 선택지 조합의 태그를 태그 CSV와 대조한다. 오류가 있으면 종료 코드 1.
//   파일이 든 작업 폴더의 index.json에 avoid(정규식)가 있으면 맞는 태그를 경고한다.
import { avoidOf, checkLines, lcg, loadTags, readTheme } from "./lib.ts";

const file = process.argv[2];
if (!file) {
  console.error("usage: node fixtures/tools/outfits/check.ts <theme.txt> [samples=15] [seed=1]");
  process.exit(1);
}
const samples = Number(process.argv[3] ?? 15);
const seed = Number(process.argv[4] ?? 1);
const { byPrompt } = loadTags();
const lines = readTheme(file);
const r = checkLines(lines, byPrompt, avoidOf(file));

const errors = r.issues.filter((i) => i.level === "error");
const warns = r.issues.filter((i) => i.level === "warn");
for (const i of [...errors, ...warns].sort((a, b) => (a.level === b.level ? a.no - b.no : a.level === "error" ? -1 : 1))) {
  console.log(`${i.level === "error" ? "오류" : "경고"} ${i.no}번 줄: ${i.msg}`);
}
const items = lines.filter((l) => !l.comment);
const comboCount = [...r.combos.values()].reduce((a, c) => a + c.length, 0);
console.log(`\n의상 ${items.length}줄, 소제목 ${lines.length - items.length}줄, 조합 ${comboCount}개, 서로 다른 태그 ${r.usedTags.size}개, 오류 ${errors.length}, 경고 ${warns.length}`);

// 많이 겹치는 태그: 다양성 확인용
const lineUse = new Map<string, number>();
for (const c of r.combos.values()) {
  const inLine = new Set(c.flatMap((s) => s.split(",").map((x) => x.trim())));
  for (const t of inLine) lineUse.set(t, (lineUse.get(t) ?? 0) + 1);
}
const top = [...lineUse].sort((a, b) => b[1] - a[1]).slice(0, 12);
console.log(`여러 줄에 나오는 태그: ${top.map(([t, n]) => `${t}×${n}`).join(", ")}`);

if (errors.length === 0 && samples > 0) {
  const rnd = lcg(seed);
  const keys = [...r.combos.keys()];
  console.log(`\n견본 ${samples}개 (줄을 고르고 그 줄의 조합 하나):`);
  for (let i = 0; i < samples && keys.length > 0; i++) {
    const no = keys[Math.floor(rnd() * keys.length)]!;
    const c = r.combos.get(no)!;
    console.log(`  [${no}] ${c[Math.floor(rnd() * c.length)]}`);
  }
}
process.exit(errors.length > 0 ? 1 : 0);
