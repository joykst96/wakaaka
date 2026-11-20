// 태그 찾기: node fixtures/tools/outfits/tags.ts [-n 30] <검색어>...
//   검색어마다 따로 찾는다(영문 이름 일부 또는 한국어 설명·키워드 일부). 일반 태그만, 게시물 많은 순.
//   출력: 프롬프트 표기 <탭> 게시물 수 <탭> 의상 묶음 또는 [분류] <탭> 설명 앞부분
// 의상 목록 만들기: node fixtures/tools/outfits/tags.ts --reference [최소 게시물 수=1000]
//   기본 와일드카드의 의상·장신구·무늬 묶음별 태그를 data/outfits-work/clothing-tags.md로 쓴다.
import { writeFileSync } from "node:fs";
import { byPopularity, loadTags, WORK, type Tag } from "./lib.ts";

const args = process.argv.slice(2);
const { tags } = loadTags();
const general = tags.filter((t) => t.category === 0);

if (args[0] === "--reference") {
  const min = Number(args[1] ?? 1000);
  const groups = new Map<string, Tag[]>();
  for (const t of general) if (t.bucket && t.postCount >= min) groups.set(t.bucket, [...(groups.get(t.bucket) ?? []), t]);
  const tier = (n: number) => (n >= 100000 ? "10만+" : n >= 10000 ? "1만+" : "1천+");
  let out = `# 의상 태그 목록 (게시물 ${min}개 이상, 묶음별, 인기 순)\n\n프롬프트 표기 그대로다(밑줄 대신 공백, 괄호는 \\( \\)). 여기 없는 태그는 tags.ts로 찾는다.\n`;
  let total = 0;
  for (const name of [...groups.keys()].sort()) {
    const list = groups.get(name)!.sort(byPopularity);
    total += list.length;
    out += `\n## ${name} (${list.length})\n`;
    let cur = "";
    for (const t of list) {
      const k = tier(t.postCount);
      if (k !== cur) out += `${cur ? "\n" : ""}【${k}】 `;
      else out += ", ";
      cur = k;
      out += t.prompt;
    }
    out += "\n";
  }
  writeFileSync(`${WORK}/clothing-tags.md`, out);
  console.log(`${WORK}/clothing-tags.md: ${groups.size} groups, ${total} tags, ${out.length} chars`);
} else {
  let n = 30;
  if (args[0] === "-n") {
    n = Number(args[1]);
    args.splice(0, 2);
  }
  if (args.length === 0) {
    console.error("usage: node fixtures/tools/outfits/tags.ts [-n 30] <keyword>...");
    process.exit(1);
  }
  for (const kwRaw of args) {
    const kw = kwRaw.toLowerCase();
    const hits = general.filter((t) => t.prompt.includes(kw) || t.name.includes(kw) || t.description.toLowerCase().includes(kw)).sort(byPopularity);
    console.log(`== ${kwRaw}: ${hits.length}개${hits.length > n ? ` 중 위 ${n}개` : ""}`);
    for (const t of hits.slice(0, n)) console.log(`${t.prompt}\t${t.postCount}\t${t.bucket ?? `[${t.bracket}]`}\t${t.body.replace(/\s+/g, " ").slice(0, 50)}`);
  }
}
