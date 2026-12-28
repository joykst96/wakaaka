// 문법 가이드의 단계와 예시 (SPEC 2절 문법, 4절 전개, DESIGN 11절 편집기).
// 예시 결과는 손으로 쓰지 않고 core expand로 전개해서 보여 준다. 그래서 가이드가 실제 동작과 어긋날 수 없다(test/guide.test.ts).

import { expand, type Doc } from "@wakaaka/core";
import { M } from "../i18n/index.ts";
import { parseLine } from "./textview.ts";

export interface GuideExample {
  /** 편집기에 쓰는 모양 그대로 (텍스트 보기 줄 형식) */
  code: string;
  /** 참조 예시에 쓰는 가짜 와일드카드: 이름 → 텍스트 보기 줄 */
  refs?: Record<string, string>;
  /** 펼친 참조로 넣을 이름 (펼치기 예시) */
  spread?: string[];
  count?: [number, number];
  sep?: string;
  caption?: string;
}

export interface GuideStep {
  title: string;
  /** 문단들. `코드`는 백틱으로 감싼다(화면에서 code로 그린다) */
  body: string[];
  examples: GuideExample[];
}

const T = M.guide.steps;

/** 단계의 차례와 예시. 글은 문구 파일(i18n/ko-guide.ts)에 있다 */
export const GUIDE: GuideStep[] = [
  {
    title: T.items.title,
    body: T.items.body,
    examples: [{ code: "red hair\nblue hair\n3* black hair", caption: T.items.captions.tripled }],
  },
  {
    title: T.count.title,
    body: T.count.body,
    examples: [{ code: "smile\nblush\nopen mouth\nclosed eyes", count: [1, 3], caption: T.count.captions.joined }],
  },
  {
    title: T.choice.title,
    body: T.choice.body,
    examples: [
      { code: "{red|blue|black} hair" },
      { code: "1girl, {|smile}, standing", caption: T.choice.captions.cleaned },
      { code: "{long|short} {straight|{wavy|curly}} hair", caption: T.choice.captions.nested },
    ],
  },
  {
    title: T.reference.title,
    body: T.reference.body,
    examples: [
      {
        code: "1girl, ${hair color}, ${eye color}",
        refs: { "hair color": "red hair\nsilver hair\nblack hair", "eye color": "blue eyes\ngreen eyes" },
      },
    ],
  },
  {
    title: T.spread.title,
    body: T.spread.body,
    examples: [{ code: "bald", spread: ["hair color"], refs: { "hair color": "red hair\nsilver hair\nblack hair" }, caption: T.spread.captions.candidates }],
  },
  {
    title: T.altWeights.title,
    body: T.altWeights.body,
    examples: [
      { code: "{3*silver|platinum} hair", caption: "silver 3 : platinum 1" },
      { code: "{5*smile|2*grin|0*frown}", caption: T.altWeights.captions.zero },
      { code: "${hair tint} hair", refs: { "hair tint": "3* silver\nplatinum" }, caption: T.altWeights.captions.byItems },
    ],
  },
  {
    title: T.escape.title,
    body: T.escape.body,
    examples: [
      { code: "\\{literal braces\\}, 100\\$, hatsune miku \\(cosplay\\)" },
      { code: "{:\\||\\m/}", caption: T.escape.captions.emoticon },
      { code: T.escape.commentLine + "\nred hair\n\\#compass", caption: T.escape.captions.comment },
    ],
  },
  {
    title: T.textView.title,
    body: T.textView.body,
    examples: [{ code: "2* smile\n*\nlaughing", caption: T.textView.captions.emptyItem }],
  },
  {
    title: T.colors.title,
    body: T.colors.body,
    examples: [
      {
        code: "{red|{3*silver|platinum}} hair, ${hair color}, (smile:1.1), <lora:detail:0.6>",
        refs: { "hair color": "black hair\nblonde hair" },
        caption: T.colors.captions.passThrough,
      },
    ],
  },
];

const B62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const fakeId = (n: number, prefix: string) => (prefix + "x".repeat(12)).slice(0, 10) + B62[Math.floor(n / 62)]! + B62[n % 62]!;

function linesToItems(code: string, idPrefix: string): Doc["items"] {
  return code.split("\n").map((line, i) => {
    const p = parseLine(line);
    const it: Doc["items"][number] = { id: idPrefix + B62[i]!, text: p.text };
    if (p.w !== undefined) it.w = p.w;
    return it;
  });
}

/** 예시를 전개할 묶음. 이름 참조는 가짜 ID로 바꾼다 */
export function exampleBundle(ex: GuideExample) {
  const names = Object.keys(ex.refs ?? {});
  const idOf = new Map(names.map((n, i) => [n, fakeId(i, "guideRef")]));
  const hashOf = new Map(names.map((n, i) => [n, fakeId(i, "guideDoc")]));
  const toStored = (code: string) => code.replace(/\$\{([^}]*)\}/g, (m, n: string) => (idOf.has(n) ? "${w:" + idOf.get(n) + "}" : m));
  const root: Doc = { schema: 1, items: linesToItems(toStored(ex.code), "r") };
  for (const [i, n] of (ex.spread ?? []).entries()) root.items.push({ id: "s" + B62[i]!, ref: { wildcard: idOf.get(n)! }, spread: true });
  if (ex.count || ex.sep !== undefined) root.select = { ...(ex.count ? { count: ex.count } : {}), ...(ex.sep !== undefined ? { sep: ex.sep } : {}) };
  const docs: Record<string, Doc> = { guideRoot000: root };
  const lock: Record<string, string> = {};
  for (const n of names) {
    docs[hashOf.get(n)!] = { schema: 1, name: n, items: linesToItems(ex.refs![n]!, "c") };
    lock[idOf.get(n)!] = hashOf.get(n)!;
  }
  return { format: 1 as const, root: "guideRoot000", lock, docs };
}

/** seed 0부터 차례로 전개해 서로 다른 결과를 최대 limit개 (빈 결과는 "(빈 결과)") */
export function exampleOutputs(ex: GuideExample, limit = 5, tries = 40): string[] {
  const b = exampleBundle(ex);
  const out: string[] = [];
  for (let s = 0; s < tries && out.length < limit; s++) {
    const r = expand(b, BigInt(s));
    if (!r.ok) return [M.guide.exampleError(r.error.code)];
    const t = r.text === "" ? M.common.emptyResult : r.text;
    if (!out.includes(t)) out.push(t);
  }
  return out;
}
