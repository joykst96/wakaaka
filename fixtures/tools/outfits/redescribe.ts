// 설명 다시 쓰기용 입력 만들기 (2026-11-22, 사용자 요청: 설명을 깔끔하게, 출처와 해시는 빼고 출처는 푸터에 한 번).
//   관리 CLI의 set-descriptions(DESIGN 9절)에 넣을 { "<와일드카드 ID>": "<설명>" } JSON을 만든다.
//
//   1) 이 도구로 만든 와일드카드(의상·배경·머리): 다시 조립한 outfits.json의 설명을, 서버에 넣을 때 받은 ID에 맞춘다.
//      node fixtures/tools/outfits/redescribe.ts seeded <작업 폴더> <seed 로그> [<작업 폴더> <seed 로그> …]
//      seed 로그는 apps/api/src/seed.ts의 출력("<ID>  <이름>" 줄)이다(test-seed.log, prod-seed.log).
//
//   2) 태그 CSV로 만든 기본 와일드카드(DESIGN 10절): 지금 설명에서 출처 문구와 해시를 빼고 문장을 다듬는다.
//      node fixtures/tools/outfits/redescribe.ts defaults <tsv>
//      tsv는 서버에서 뽑은 "<ID>\t<설명>" 줄이다. 모르는 형식의 설명이 하나라도 있으면 멈춘다.
//
//   결과는 표준 출력(JSON), 요약은 표준 오류.
import { readFileSync } from "node:fs";

const [mode, ...rest] = process.argv.slice(2);
const out: Record<string, string> = {};

/** 기본 와일드카드 설명의 꼬리: 확률 문구와 출처 */
const TAIL = String.raw`\. 모두 같은 확률\. 출처 Hugging Face mengod-hf/danbooru-tags-kr \(sha256 [0-9a-f]{12}\), 한국어 설명 CC BY-SA 4\.0$`;
const RULES: Array<[RegExp, (m: RegExpExecArray) => string]> = [
  // Danbooru 일반 태그 [의상 > 교복] 420개 중 하나(학교 교복(작품별 교복 포함)).
  [new RegExp(String.raw`^Danbooru (?:일반|메타) 태그 \[[^\]]+\] ([\d,]+)개 중 하나(?:\((.+)\))?` + TAIL), (m) => `${m[2] ? `${m[2]}. ` : ""}태그 ${m[1]}개 중 하나가 나온다.`],
  // Danbooru 캐릭터 태그 중 원신 캐릭터 399명 중 하나.
  [new RegExp(String.raw`^Danbooru 캐릭터 태그 중 (.+) 캐릭터 ([\d,]+)명 중 하나` + TAIL), (m) => `${m[1]} 캐릭터 ${m[2]}명 중 하나가 나온다.`],
  // Danbooru 작가 태그 34,104개 중 post_count 순 1,001~5,000번째에서 하나.
  [
    new RegExp(String.raw`^Danbooru (작가|작품) 태그 ([\d,]+)개 중 post_count 순 ([\d,]+)~([\d,]+)번째에서 하나` + TAIL),
    (m) => `${m[1]} 태그 ${m[2]}개 가운데 게시물이 많은 순서로 ${m[3]}~${m[4]}번째에서 하나가 나온다.`,
  ],
  [
    new RegExp(String.raw`^작품별 묶음에 들지 않은 Danbooru 캐릭터 태그 ([\d,]+)개 중 post_count 순 ([\d,]+)~([\d,]+)번째에서 하나` + TAIL),
    (m) => `작품별 묶음에 들지 않은 캐릭터 태그 ${m[1]}개 가운데 게시물이 많은 순서로 ${m[2]}~${m[3]}번째에서 하나가 나온다.`,
  ],
];

if (mode === "seeded") {
  if (rest.length === 0 || rest.length % 2 !== 0) throw new Error("usage: redescribe.ts seeded <work dir> <seed log> …");
  for (let i = 0; i < rest.length; i += 2) {
    const work = rest[i]!;
    const data = JSON.parse(readFileSync(`${work}/outfits.json`, "utf8")) as { wildcards: Array<{ name: string; doc: { description?: string } }> };
    const idOf = new Map<string, string>();
    for (const line of readFileSync(rest[i + 1]!, "utf8").split(/\r?\n/)) {
      const m = /^([0-9A-Za-z]{12}) {2}(.+)$/.exec(line);
      if (m) idOf.set(m[2]!, m[1]!);
    }
    let n = 0;
    for (const w of data.wildcards) {
      const id = idOf.get(w.name);
      if (!id) throw new Error(`${rest[i + 1]}: no ID for "${w.name}"`);
      if (out[id] !== undefined) throw new Error(`duplicate ID ${id}`);
      out[id] = w.doc.description ?? "";
      n++;
    }
    if (n !== idOf.size) throw new Error(`${rest[i + 1]}: ${idOf.size} IDs in the log but ${n} wildcards in ${work}`);
    console.error(`${work}: ${n}`);
  }
} else if (mode === "defaults") {
  const file = rest[0];
  if (!file) throw new Error("usage: redescribe.ts defaults <tsv>");
  const kinds = new Array<number>(RULES.length).fill(0);
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    if (line === "") continue;
    const tab = line.indexOf("\t");
    const id = line.slice(0, tab);
    const desc = line.slice(tab + 1);
    if (!/^[0-9A-Za-z]{12}$/.test(id)) throw new Error(`bad line: ${line.slice(0, 80)}`);
    const k = RULES.findIndex(([re]) => re.test(desc));
    if (k < 0) throw new Error(`unknown description format (${id}): ${desc}`);
    const [re, fn] = RULES[k]!;
    out[id] = fn(re.exec(desc)!);
    kinds[k]!++;
  }
  console.error(`defaults: ${Object.keys(out).length} (일반·메타 ${kinds[0]}, 작품별 캐릭터 ${kinds[1]}, 작가·작품 순위 ${kinds[2]}, 캐릭터 순위 ${kinds[3]})`);
} else throw new Error("usage: redescribe.ts seeded|defaults …");

for (const [id, d] of Object.entries(out)) {
  if (/출처|sha256|mengod|CC BY|대조했다|선택지까지/.test(d)) throw new Error(`leftover boilerplate (${id}): ${d}`);
  if (d.trim() === "" || d !== d.trim()) throw new Error(`empty or untrimmed (${id})`);
}
process.stdout.write(JSON.stringify(out, null, 0) + "\n");
