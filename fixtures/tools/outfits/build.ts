// "랜덤 여자의상"·"랜덤 남자의상"·"랜덤 배경" 조립: [OUTFITS_WORK=data/outfits-men-work] node fixtures/tools/outfits/build.ts [--allow-missing]
//   <작업 폴더>/index.json + themes/<slug>.txt → <작업 폴더>/outfits.json (apps/api/src/seed.ts가 읽는 wakaaka-examples/1)
//   - index.json의 label("여자" 기본, "남자")이 이름 앞부분(<label>의상 > …, <label>의상 부품 > …)을 정한다. avoid는 경고할 태그 정규식.
//   - 의상이 아닌 작업(배경)은 index.json의 profile로 이름 앞부분·태그 목록·분류·문구를 바꾼다(lib.ts의 Profile).
//   - themes: 파일 하나 = 와일드카드 하나(한 줄 = 항목 하나). part는 조합용 부품 풀이고 count로 뽑는 개수를 정한다.
//   - groups: 다른 와일드카드를 부르는 묶음. 항목은 ref(이름) 또는 `${이름}`이 든 text.
//   테마 파일마다 check.ts와 같은 검사를 하고(오류가 있으면 멈춘다), 저장 스키마 검사와 전개까지 해 본다.
//   넣기: node apps/api/src/seed.ts <작업 폴더>/outfits.json <소유자>
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { docSchema, expand, type Doc } from "../../../packages/core/src/index.ts";
import { checkLines, loadProfile, loadTags, readTheme, WORK } from "./lib.ts";

interface Theme {
  slug: string;
  name: string;
  desc: string;
  part?: boolean;
  count?: [number, number];
  /** 부품 풀 설명에 적는, 이 부품을 쓰는 묶음 이름(없으면 profile.comboName). 한 작업 폴더에 조합 묶음이 둘 이상일 때 */
  usedBy?: string;
}
interface GroupItem {
  ref?: string;
  text?: string;
  w: number;
}
interface Group {
  name: string;
  desc: string;
  items: GroupItem[];
}
interface Index {
  owner: string;
  /** 이름 앞부분: "여자"(기본) 또는 "남자" */
  label?: string;
  themes: Theme[];
  groups: Group[];
}

const allowMissing = process.argv.includes("--allow-missing");
const index = JSON.parse(readFileSync(`${WORK}/index.json`, "utf8")) as Index;
const profile = loadProfile(WORK);
const PART = profile.partPrefix;
const THEME = profile.themePrefix;
const UNIT_NAME = profile.unit.split(" ")[0]!; // "의상", "장면"
/** 로그용: `${<label>의상 부품 > 상의}` → `상의` */
const partShort = (text: string) => text.replace(/\$\{([^}]+)\}/g, (m, name: string) => (name.startsWith(PART) ? name.slice(PART.length) : m));

const B62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
function b62(input: string, n: number): string {
  let x = BigInt("0x" + createHash("sha256").update(input).digest("hex"));
  let s = "";
  for (let i = 0; i < n; i++) {
    s += B62[Number(x % 62n)];
    x /= 62n;
  }
  return s;
}
const wcId = (name: string) => b62(`wakaaka-outfits/${name}`, 12);

const { byPrompt } = loadTags(profile);
const wildcards: Array<{ id: string; name: string; categories: number[]; doc: Doc }> = [];
const have = new Set<string>();
let failed = false;
let outfitTotal = 0;
let comboTotal = 0;
let partTotal = 0;
const allTags = new Set<string>();

for (const th of index.themes) {
  const path = `${WORK}/themes/${th.slug}.txt`;
  if (!existsSync(path)) {
    console.error(`${allowMissing ? "skip" : "MISSING"}: ${path}`);
    if (!allowMissing) failed = true;
    continue;
  }
  const lines = readTheme(path);
  const r = checkLines(lines, byPrompt, profile);
  const errors = r.issues.filter((i) => i.level === "error");
  if (errors.length > 0) {
    failed = true;
    for (const e of errors) console.error(`${th.slug} ${e.no}번 줄: ${e.msg}`);
    continue;
  }
  const n = lines.filter((l) => !l.comment).length;
  const combos = [...r.combos.values()].reduce((a, c) => a + c.length, 0);
  if (th.part) partTotal += n;
  else {
    outfitTotal += n;
    comboTotal += combos;
  }
  for (const t of r.usedTags.keys()) allTags.add(t);
  const used = new Set<string>();
  const items = lines.map((l) => {
    let id = b62(`${th.slug}/${l.text}`, 6);
    for (let k = 1; used.has(id); k++) id = b62(`${th.slug}/${l.text}/${k}`, 6);
    used.add(id);
    return { id, text: l.text };
  });
  const count = th.count ?? [1, 1];
  // 설명은 짧게: 무엇인지와 몇 개 중에서 나오는지만. 출처는 사이트 푸터에 한 번 적는다(DESIGN 11절 "푸터", 2026-11-22 사용자 요청)
  const pick = count[0] === count[1] ? (count[0] === 1 ? "하나가 나온다" : `${count[0]}개가 나온다`) : count[0] === 0 && count[1] === 1 ? "하나가 나오거나 안 나온다" : `${count[0]}~${count[1]}개가 나온다`;
  const description = th.part
    ? `'${th.usedBy ?? profile.comboName}'의 부품: ${th.desc.replace(/^조합용 부품: /, "")}. ${n}${profile.partCounter} 중 ${pick}.`
    : `${th.desc}. ${n}${profile.counter} 중 하나가 나온다.`;
  const doc: Doc = {
    schema: 1,
    name: th.name,
    description,
    select: { count, sep: ", " },
    items,
  };
  wildcards.push({ id: wcId(th.name), name: th.name, categories: profile.categories, doc });
  have.add(th.name);
  const warns = r.issues.filter((i) => i.level === "warn" && !(th.part && /태그가 \d+개뿐/.test(i.msg))).length;
  console.log(`${th.slug}\t${n}${th.part ? profile.partCounter : profile.counter}\t조합 ${combos}\t경고 ${warns}`);
}
if (failed) {
  console.error("오류가 있어 조립하지 않았다");
  process.exit(1);
}

// 묶음: 빠진 테마(--allow-missing)를 가리키는 항목은 뺀다
for (const g of index.groups) have.add(g.name);
const groupIds: Array<{ g: Group; id: string; itemName: Map<string, string> }> = [];
for (const g of index.groups) {
  const itemName = new Map<string, string>();
  const items: Doc["items"] = [];
  for (const it of g.items) {
    if (it.ref !== undefined) {
      if (!have.has(it.ref)) {
        if (!allowMissing) throw new Error(`${g.name}: unknown ref "${it.ref}"`);
        continue;
      }
      const id = b62(`group/${g.name}/ref/${it.ref}`, 6);
      itemName.set(id, it.ref);
      items.push({ id, ref: { wildcard: wcId(it.ref) }, w: it.w });
    } else if (it.text !== undefined) {
      let missing = false;
      const text = it.text.replace(/\$\{([^}]+)\}/g, (_, name: string) => {
        if (!have.has(name)) missing = true;
        return `\${w:${wcId(name)}}`;
      });
      if (missing) {
        if (!allowMissing) throw new Error(`${g.name}: unknown name in "${it.text}"`);
        continue;
      }
      const id = b62(`group/${g.name}/text/${it.text}`, 6);
      itemName.set(id, partShort(it.text));
      items.push({ id, text, w: it.w });
    }
  }
  const doc: Doc = { schema: 1, name: g.name, description: g.desc, select: { count: [1, 1], sep: ", " }, items };
  wildcards.push({ id: wcId(g.name), name: g.name, categories: profile.groupCategories, doc });
  groupIds.push({ g, id: wcId(g.name), itemName });
}

// 저장 스키마와 크기
for (const w of wildcards) {
  const p = docSchema.safeParse(w.doc);
  if (!p.success) throw new Error(`${w.name}: ${JSON.stringify(p.error.issues.slice(0, 3))}`);
  const bytes = Buffer.byteLength(JSON.stringify(w.doc));
  if (bytes > 256 * 1024) throw new Error(`${w.name}: ${bytes} bytes`);
  if ([...w.name].length > 64) throw new Error(`${w.name}: name too long`);
}
if (new Set(wildcards.map((w) => w.id)).size !== wildcards.length) throw new Error("duplicate wildcard id");

// 전개: 해시 자리에 와일드카드 ID를 그대로 쓴다(전개기는 해시를 검증하지 않는다, SPEC 3.2)
const lock = Object.fromEntries(wildcards.map((w) => [w.id, w.id]));
const docs = Object.fromEntries(wildcards.map((w) => [w.id, w.doc]));
// 전개기가 부를 때마다 묶음 전체를 검사해서 한 번에 수 ms가 든다. 묶음마다 N번.
const N = Number(process.env.OUTFITS_EXPAND_N ?? 3000);
for (const { g, id, itemName } of groupIds) {
  const picked = new Map<string, number>();
  const samples: string[] = [];
  const distinct = new Set<string>();
  let tagSum = 0;
  for (let seed = 1; seed <= N; seed++) {
    let first: string | null = null;
    const r = expand({ format: 1, root: id, lock, docs }, BigInt(seed), {
      trace: (e) => {
        if (e.type === "pick" && e.hash === id && first === null) first = e.keys.flat().find((k) => itemName.has(k)) ?? e.keys.flat().join("/");
      },
    });
    if (!r.ok) throw new Error(`${g.name} seed ${seed}: ${JSON.stringify(r.error)}`);
    if (r.text.trim() === "" || /,\s*,|\{|\}|\$/.test(r.text)) throw new Error(`${g.name} seed ${seed}: bad result "${r.text}"`);
    const parts = r.text.split(",").map((s) => s.trim());
    for (const t of parts) if (!byPrompt.has(t)) throw new Error(`${g.name} seed ${seed}: unknown tag "${t}" in "${r.text}"`);
    tagSum += parts.length;
    distinct.add(r.text);
    if (first !== null) picked.set(first, (picked.get(first) ?? 0) + 1);
    if (seed <= 8) samples.push(r.text);
  }
  console.log(`\n== ${g.name}: 전개 ${N}번 통과, 서로 다른 결과 ${distinct.size}개, 평균 태그 ${(tagSum / N).toFixed(1)}개`);
  const sumW = g.items.reduce((a, it) => a + it.w, 0);
  console.log(
    "  뽑힌 횟수(기대): " +
      [...itemName]
        .map(([k, name]) => {
          const w = g.items.find((it) => (it.ref ?? partShort(it.text!)) === name)?.w ?? 0;
          return `${(name.startsWith(THEME) ? name.slice(THEME.length) : name).slice(0, 24)} ${picked.get(k) ?? 0}(${Math.round((N * w) / sumW)})`;
        })
        .join(" | "),
  );
  for (const s of samples) console.log(`  ${s}`);
}

const out = { format: "wakaaka-examples/1", owner: index.owner, wildcards };
const json = JSON.stringify(out);
writeFileSync(`${WORK}/outfits.json`, json);
console.log(
  `\n${WORK}/outfits.json: 와일드카드 ${wildcards.length}개(묶음 ${index.groups.length} 포함), ${UNIT_NAME} ${outfitTotal}${profile.counter}(조합 ${comboTotal}가지), 부품 ${partTotal}${profile.partCounter}, 태그 ${allTags.size}종, ${json.length} bytes, sha256 ${createHash("sha256").update(json).digest("hex").slice(0, 12)}`,
);
