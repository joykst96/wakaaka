// 머리 모양 작업의 추가 검사: OUTFITS_WORK=data/hair-work node fixtures/tools/outfits/hair-audit.ts [횟수=5000]
//   check.ts는 태그가 실제로 있는지만 본다. 여기서는 머리 모양에만 있는 약속을 본다.
//   1) 길이 태그는 결과마다 정확히 하나(머리색 와일드카드는 0개)
//   2) 머리 모양에는 색 태그가 없고, 머리색에는 색 태그만 있다
//   3) 남자 머리에는 여성스러운 머리 모양·장식이 없다
//   4) 조합 묶음의 결과에 같은 태그가 두 번 나오지 않는다(부품 풀끼리 태그가 겹치면 생긴다)
//   손으로 쓴 테마와 부품 풀은 모든 선택지 조합을, 묶음은 seed를 바꿔 전개해 본다.
import { readFileSync } from "node:fs";
import { cleanup, expand, isComment, parse, type Doc } from "../../../packages/core/src/index.ts";
import { expansions, MAX_COMBOS, WORK } from "./lib.ts";

const N = Number(process.argv[2] ?? 5000);
const data = JSON.parse(readFileSync(`${WORK}/outfits.json`, "utf8")) as { wildcards: Array<{ id: string; name: string; doc: Doc }> };

const LENGTH = new Set(["very short hair", "short hair", "medium hair", "long hair", "very long hair", "absurdly long hair"]);
const COLOR = /^(black|blonde|brown|blue|pink|white|grey|purple|red|green|orange|aqua) hair$|^(multicolored|two-tone|gradient|streaked|split-color|rainbow|striped) hair$|streaks?$|^colored (inner hair|tips)$|^roots \\\(hair\\\)$|^single hair streak$/;
const FEMININE = /twintails|drill|^hime cut$|ribbon|(^| )bow$|^hair flower$|hairclip|^hair bobbles$|scrunchie|two side up|one side up|double bun|hair rings|^tiara$|^head wreath$/;
/** 길이를 품은 태그: 조합에서 다른 길이와 만나면 안 된다 */
const LENGTH_IN_NAME = /^(short (twintails|ponytail|side ponytail|braid)|very long braid|low-tied long hair|low-braided long hair|very long sidelocks)$/;

const tagsOf = (text: string) => cleanup(text).split(",").map((s) => s.trim()).filter((s) => s !== "");
let problems = 0;
const report = (msg: string) => {
  problems++;
  if (problems <= 60) console.log(msg);
};

type Kind = "color" | "style" | "part-with-length" | "part-no-length";
const kindOf = (name: string): Kind | null =>
  name.startsWith("머리색 > ")
    ? "color"
    : / 머리 > /.test(name)
      ? "style"
      : /부품 > (짧은 머리|기본 형태)$/.test(name)
        ? "part-with-length"
        : / 머리 부품 > /.test(name)
          ? "part-no-length"
          : null;

// 1~3: 잎 와일드카드의 모든 조합
const partTags = new Map<string, Set<string>>();
for (const w of data.wildcards) {
  const kind = kindOf(w.name);
  if (kind === null) continue;
  const all = new Set<string>();
  for (const it of w.doc.items) {
    if (it.text === undefined || isComment(it.text)) continue;
    const p = parse(it.text, "stored");
    if (!p.ok) throw new Error(`${w.name}: ${it.text}`);
    for (const combo of expansions(p.nodes, MAX_COMBOS) ?? []) {
      const tags = tagsOf(combo);
      for (const t of tags) all.add(t);
      const lengths = tags.filter((t) => LENGTH.has(t));
      const colors = tags.filter((t) => COLOR.test(t));
      const want = kind === "style" || kind === "part-with-length" ? 1 : 0;
      if (lengths.length !== want) report(`길이 태그 ${lengths.length}개(기대 ${want}): [${w.name}] ${combo}`);
      if (kind === "color" ? colors.length !== tags.length : colors.length > 0) report(`색 태그 문제: [${w.name}] ${combo}`);
      if (w.name.startsWith("남자 ")) for (const t of tags) if (FEMININE.test(t)) report(`남자 머리에 여성스러운 태그 "${t}": [${w.name}] ${combo}`);
      if (kind === "part-no-length") for (const t of tags) if (LENGTH_IN_NAME.test(t)) report(`길이를 품은 태그 "${t}": [${w.name}] ${combo}`);
    }
  }
  if (kind.startsWith("part")) partTags.set(w.name, all);
}

// 부품 풀끼리 겹치는 태그(같은 성별 안에서)
const partNames = [...partTags.keys()];
for (let i = 0; i < partNames.length; i++)
  for (let j = i + 1; j < partNames.length; j++) {
    const a = partNames[i]!;
    const b = partNames[j]!;
    if (a.slice(0, 2) !== b.slice(0, 2)) continue;
    // 푼 머리·묶는 법·짧은 머리는 셋 중 하나만 뽑히므로 서로 겹쳐도 된다
    const base = /부품 > (푼 머리|묶는 법|짧은 머리)$/;
    if (base.test(a) && base.test(b)) continue;
    const both = [...partTags.get(a)!].filter((t) => partTags.get(b)!.has(t));
    if (both.length > 0) console.log(`겹치는 태그: ${a} ∩ ${b} = ${both.join(", ")}`);
  }

// 4: 묶음을 전개해 본다
const lock = Object.fromEntries(data.wildcards.map((w) => [w.id, w.id]));
const docs = Object.fromEntries(data.wildcards.map((w) => [w.id, w.doc]));
for (const w of data.wildcards) {
  if (!w.name.startsWith("랜덤 ")) continue;
  const isColor = w.name === "랜덤 머리색";
  const withColor = /머리$/.test(w.name);
  let dup = 0;
  let badLen = 0;
  let badColor = 0;
  const dupTags = new Map<string, number>();
  let example = "";
  for (let seed = 1; seed <= N; seed++) {
    const r = expand({ format: 1, root: w.id, lock, docs }, BigInt(seed));
    if (!r.ok) throw new Error(`${w.name} seed ${seed}`);
    const tags = tagsOf(r.text);
    const seen = new Set<string>();
    let hadDup = false;
    for (const t of tags) {
      if (seen.has(t)) {
        hadDup = true;
        dupTags.set(t, (dupTags.get(t) ?? 0) + 1);
      }
      seen.add(t);
    }
    if (hadDup) {
      dup++;
      if (example === "") example = r.text;
    }
    if (tags.filter((t) => LENGTH.has(t)).length !== (isColor ? 0 : 1)) badLen++;
    const hasColor = tags.some((t) => COLOR.test(t));
    if (hasColor !== (isColor || withColor)) badColor++;
  }
  console.log(
    `${w.name}: ${N}번, 같은 태그 두 번 ${dup}번(${((dup / N) * 100).toFixed(2)}%), 길이 태그 어긋남 ${badLen}, 색 어긋남 ${badColor}` +
      (dup > 0 ? `\n  겹친 태그: ${[...dupTags].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t, n]) => `${t}×${n}`).join(", ")}\n  예: ${example}` : ""),
  );
  problems += badLen + badColor;
}
console.log(problems === 0 ? "문제 없음" : `문제 ${problems}건`);
process.exit(problems === 0 ? 0 : 1);
