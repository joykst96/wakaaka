// 조립 결과 통계: node fixtures/tools/outfits/stats.ts [묶음 이름="랜덤 여자의상 조합"] [횟수=2000]
//   묶음을 여러 seed로 전개해, 하위 와일드카드마다 몇 번의 전개에서 항목이 뽑혔는지와 결과 길이 분포를 본다.
//   0~1개·0~2개로 둔 부품 풀이 기대한 비율로 나오는지 확인하는 데 쓴다.
import { readFileSync } from "node:fs";
import { expand, type Doc } from "../../../packages/core/src/index.ts";
import { WORK } from "./lib.ts";

const rootName = process.argv[2] ?? "랜덤 여자의상 조합";
const N = Number(process.argv[3] ?? 2000);
const data = JSON.parse(readFileSync(`${WORK}/outfits.json`, "utf8")) as { wildcards: Array<{ id: string; name: string; doc: Doc }> };
const root = data.wildcards.find((w) => w.name === rootName);
if (!root) throw new Error(`no wildcard named ${rootName}`);
const nameOf = new Map(data.wildcards.map((w) => [w.id, w.name]));
const lock = Object.fromEntries(data.wildcards.map((w) => [w.id, w.id]));
const docs = Object.fromEntries(data.wildcards.map((w) => [w.id, w.doc]));

const hit = new Map<string, number>(); // 와일드카드 → 항목이 하나 이상 뽑힌 전개 수
const picks = new Map<string, number>(); // 와일드카드 → 뽑힌 항목 수 합
const lengths: number[] = [];
let dupTag = 0;
for (let seed = 1; seed <= N; seed++) {
  const seen = new Set<string>();
  const r = expand({ format: 1, root: root.id, lock, docs }, BigInt(seed), {
    trace: (e) => {
      if (e.type !== "pick") return;
      const name = nameOf.get(e.hash) ?? e.hash;
      picks.set(name, (picks.get(name) ?? 0) + e.keys.length);
      if (e.keys.length > 0 && !seen.has(name)) {
        seen.add(name);
        hit.set(name, (hit.get(name) ?? 0) + 1);
      }
    },
  });
  if (!r.ok) throw new Error(`seed ${seed}: ${JSON.stringify(r.error)}`);
  const tags = r.text.split(",").map((s) => s.trim());
  lengths.push(tags.length);
  if (new Set(tags).size !== tags.length) dupTag++;
}
lengths.sort((a, b) => a - b);
console.log(`${rootName}: ${N}번`);
console.log(`태그 수: 최소 ${lengths[0]}, 가운데 ${lengths[N >> 1]}, 90% ${lengths[Math.floor(N * 0.9)]}, 최대 ${lengths[N - 1]}. 같은 태그가 두 번 나온 결과 ${dupTag}번(${((dupTag / N) * 100).toFixed(1)}%)`);
for (const [name, n] of [...hit].sort((a, b) => b[1] - a[1])) console.log(`  ${name}\t뽑힌 전개 ${n}(${((n / N) * 100).toFixed(0)}%)\t항목 수 합 ${picks.get(name)}`);
