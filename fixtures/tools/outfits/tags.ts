// 태그 찾기: node fixtures/tools/outfits/tags.ts [-n 30] <검색어>...
//   검색어마다 따로 찾는다(영문 이름 일부 또는 한국어 설명·키워드 일부). 일반 태그만, 게시물 많은 순.
//   출력: 프롬프트 표기 <탭> 게시물 수 <탭> 목록의 묶음 또는 [분류] <탭> 설명 앞부분
// 태그 목록 만들기: [OUTFITS_WORK=…] node fixtures/tools/outfits/tags.ts --reference [최소 게시물 수=1000]
//   기본 와일드카드에서 그 작업이 쓰는 묶음별 태그를 <작업 폴더>/clothing-tags.md(배경은 background-tags.md)로 쓴다.
//   어느 묶음을 쓰는지는 <작업 폴더>/index.json에서 읽는다(lib.ts의 Profile). 검색도 OUTFITS_WORK를 주면 그 작업의 묶음 이름이 나온다.
import { writeFileSync } from "node:fs";
import { byPopularity, loadProfile, loadTags, WORK, type Tag } from "./lib.ts";

const args = process.argv.slice(2);
const profile = loadProfile();
const { tags } = loadTags(profile);
const general = tags.filter((t) => t.category === 0);

if (args[0] === "--reference") {
  const min = Number(args[1] ?? 1000);
  const groups = new Map<string, Tag[]>();
  for (const t of general) if (t.bucket && t.postCount >= min) groups.set(t.bucket, [...(groups.get(t.bucket) ?? []), t]);
  const tier = (n: number) => (n >= 100000 ? "10만+" : n >= 10000 ? "1만+" : n >= 1000 ? "1천+" : "1천 미만");
  let out = `# ${profile.referenceTitle} (게시물 ${min}개 이상, 묶음별, 인기 순)\n\n프롬프트 표기 그대로다(밑줄 대신 공백, 괄호는 \\( \\)). 여기 없는 태그는 tags.ts로 찾는다.\n`;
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
  writeFileSync(`${WORK}/${profile.referenceFile}`, out);
  console.log(`${WORK}/${profile.referenceFile}:${groups.size} groups, ${total} tags, ${out.length} chars`);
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
