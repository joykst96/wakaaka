// 서버 결과와 대조할 로컬 전개: node fixtures/tools/outfits/local-resolve.ts <묶음 이름> <seed>...
//   outfits.json을 로컬 전개기로 전개해 seed마다 한 줄씩 낸다. 서버의 /api/w/{id}/resolve 결과와 글자까지 같아야 한다
//   (하위 seed 경로는 항목 ID와 노드 번호만 쓰고 와일드카드 ID는 쓰지 않으므로, 서버가 새 ID를 줘도 결과가 같다. DESIGN 2절).
import { readFileSync } from "node:fs";
import { expand, type Doc } from "../../../packages/core/src/index.ts";
import { WORK } from "./lib.ts";

const [rootName, ...seeds] = process.argv.slice(2);
const data = JSON.parse(readFileSync(`${WORK}/outfits.json`, "utf8")) as { wildcards: Array<{ id: string; name: string; doc: Doc }> };
const root = data.wildcards.find((w) => w.name === rootName);
if (!root) throw new Error(`no wildcard named ${rootName}`);
const lock = Object.fromEntries(data.wildcards.map((w) => [w.id, w.id]));
const docs = Object.fromEntries(data.wildcards.map((w) => [w.id, w.doc]));
for (const s of seeds) {
  const r = expand({ format: 1, root: root.id, lock, docs }, BigInt(s));
  console.log(r.ok ? r.text : `ERROR ${JSON.stringify(r.error)}`);
}
