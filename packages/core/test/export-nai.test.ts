// NovelAI 내보내기 (DESIGN 11절). NAI의 뽑기 규칙(|| 로 나눈 홀수 번째 조각에서 하나, 같은 확률)을 흉내 내
// 변환 결과의 확률을 전개기와 비교한다. 규칙의 근거는 NOTES 2026-12-28.

import { describe, expect, test } from "vitest";
import { cleanup } from "../src/cleanup.ts";
import { expand } from "../src/expand.ts";
import { toNaiPrompt } from "../src/export-nai.ts";

type Docs = Record<string, unknown[] | { items: unknown[]; select: unknown }>;
/** 이름 한 글자 → 와일드카드 ID. 텍스트의 $X는 ${w:XXXXXXXXXXXX} */
const wid = (c: string) => c.repeat(12);
const refs = (s: string) => s.replace(/\$([A-Z])/g, (_, c: string) => "${w:" + wid(c) + "}");
const items = (list: unknown[]) =>
  list.map((x, i) => {
    const it = typeof x === "string" ? { text: x } : (x as Record<string, unknown>);
    return { id: "i" + i, ...it, ...(typeof it.text === "string" ? { text: refs(it.text) } : {}) };
  });
const bundle = (root: Docs[string], subs: Docs = {}) => {
  const doc = (d: Docs[string]) => (Array.isArray(d) ? { schema: 1, items: items(d) } : { schema: 1, items: items(d.items), select: d.select });
  const names = Object.keys(subs);
  return {
    format: 1,
    root: "root00000000",
    lock: Object.fromEntries(names.map((n) => [wid(n), "doc" + n + "00000000"])),
    docs: { root00000000: doc(root), ...Object.fromEntries(names.map((n) => ["doc" + n + "00000000", doc(subs[n]!)])) },
  };
};
const nai = (b: unknown) => {
  const r = toNaiPrompt(b, { rootWildcard: "ROOTrootROOT" });
  if (!r.ok) throw new Error(r.error.code);
  return r;
};
const text = (root: Docs[string], subs?: Docs) => nai(bundle(root, subs)).text;
const codes = (root: Docs[string], subs?: Docs) => nai(bundle(root, subs)).warnings.map((w) => w.code);

const norm = (s: string) => cleanup(s).replace(/\\([()])/g, "$1").replace(/ +/g, " ").replace(/ ,/g, ",");
/** NAI가 이 프롬프트에서 내는 결과의 정확한 확률 */
function naiDistribution(prompt: string): Map<string, number> {
  const pieces = prompt.split("||");
  expect(pieces.length % 2, "닫히지 않은 구간").toBe(1);
  let acc = new Map([["", 1]]);
  pieces.forEach((piece, i) => {
    const opts = i % 2 === 1 ? piece.split("|") : [piece];
    const next = new Map<string, number>();
    for (const [s, p] of acc) for (const o of opts) next.set(s + o, (next.get(s + o) ?? 0) + p / opts.length);
    acc = next;
  });
  const out = new Map<string, number>();
  for (const [s, p] of acc) out.set(norm(s), (out.get(norm(s)) ?? 0) + p);
  return out;
}
/** 전개기를 N번 돌린 분포와의 거리(0 같음, 1 전혀 다름). seed가 고정이라 결과도 고정이다. */
function distance(b: unknown, N = 6000): number {
  const seen = new Map<string, number>();
  for (let s = 0; s < N; s++) {
    const r = expand(b, BigInt(s));
    if (!r.ok) throw new Error(r.error.code);
    const t = norm(r.text);
    seen.set(t, (seen.get(t) ?? 0) + 1 / N);
  }
  const want = naiDistribution(nai(b).text);
  let d = 0;
  for (const k of new Set([...seen.keys(), ...want.keys()])) d += Math.abs((seen.get(k) ?? 0) - (want.get(k) ?? 0));
  return d / 2;
}

describe("변환 모양", () => {
  test("항목은 한 구간, 하나뿐이면 글자만, 비면 빈 글자", () => {
    expect(text(["red", "blue"])).toBe("||red|blue||");
    expect(text(["1girl, solo"])).toBe("1girl, solo");
    expect(text([])).toBe("");
  });
  test("가중치는 최대공약수로 줄여 되풀이, 0과 주석은 뺀다", () => {
    expect(text([{ text: "a", w: 30 }, { text: "b", w: 10 }, { text: "c", w: 0 }, "# 메모"].map((x, i) => (i === 3 ? { text: "# 메모", w: 7 } : x)))).toBe("||a|a|a|b||");
  });
  test("글과 나란한 참조와 선택지는 그 자리에", () => {
    expect(text(["1girl, $X hair, {smile|{3*open|closed} mouth}"], { X: ["red", "blue"] })).toBe(
      "1girl, ||red|blue|| hair, ||smile|smile|smile|smile|open mouth|open mouth|open mouth|closed mouth||",
    );
  });
  test("보기 안의 중첩은 조합으로 펼치고 확률을 지킨다", () => {
    expect(text(["long $X hair", "bald"], { X: ["red", "blue"] })).toBe("||long red hair|long blue hair|bald|bald||");
  });
  test("펼친 참조는 같은 구간에", () => {
    expect(text(["a", { ref: { wildcard: wid("X") }, spread: true }], { X: ["b", "c"] })).toBe("||a|b|c||");
  });
  test("빈 보기: 쉼표 사이면 쉼표, 글 중간이면 공백. ||| 는 생기지 않는다", () => {
    expect(text(["1girl, {hat|}, rain"])).toBe("1girl, ||hat|,||, rain");
    expect(text(["a {red|} hat"])).toBe("a ||red| || hat");
    expect(text(["hat", ""])).toBe("||hat|,||");
  });
  test("이스케이프한 괄호를 풀고 NAI 강조는 그대로", () => {
    expect(text(["hatsune miku \\(cosplay\\), 1.2::red hair::, \\m/"])).toBe("hatsune miku (cosplay), 1.2::red hair::, \\m/");
  });
  test("개수: 조합이 적으면 순서까지 펼치고, 전부 뽑으면 문서 순서", () => {
    expect(text({ items: ["a", "b", "c"], select: { count: [2, 2] } })).toBe("||a, b|a, c|b, a|b, c|c, a|c, b||");
    expect(text({ items: ["a", "$X", "c"], select: { count: [3, 9], sep: " and " } }, { X: ["x", "y"] })).toBe("a and ||x|y|| and c");
    expect(codes({ items: ["a", "b"], select: { count: [2, 2] } })).toEqual(["W_ORDER"]);
  });
});

describe("전개기와 확률이 같다", () => {
  const cases: [string, unknown][] = [
    ["가중치", bundle([{ text: "a", w: 5 }, { text: "b", w: 2 }, "c"])],
    ["중첩 선택지와 참조", bundle(["x {2*$X|{b|3*c} d}", { text: "$X, $X", w: 2 }], { X: [{ text: "p", w: 3 }, "q"] })],
    ["빈 보기", bundle(["1girl, {hat|2*}, $X, rain", "z"], { X: ["", "coat"] })],
    ["개수 0~2, 가중치", bundle({ items: [{ text: "a", w: 3 }, "b", "c"], select: { count: [0, 2] } })],
    ["개수가 후보보다 큼", bundle({ items: ["a", "b", "c"], select: { count: [1, 6], sep: " and " } })],
    ["보기 안의 개수 뽑기", bundle(["wearing $X", "nude"], { X: { items: ["hat", { text: "", w: 2 }, "{red|blue} coat"], select: { count: [1, 2] } } })],
  ];
  test.each(cases)("%s", (_, b) => {
    expect(nai(b).warnings).toEqual([]);
    expect(distance(b)).toBeLessThan(0.04);
  });
});

describe("조합이 많을 때", () => {
  const many = (p: string, n: number) => Array.from({ length: n }, (_, i) => p + i);
  test("단순 목록은 길어도 그대로 다 넣는다", () => {
    const r = nai(bundle(many("a", 3000)));
    expect(r.text.split("|").length).toBe(3000 + 4);
    expect(r.warnings.map((w) => w.code)).toEqual(["W_SIZE"]);
  });
  test("넘치는 보기만 일부 조합으로, 보기끼리의 확률은 그대로", () => {
    const b = bundle([{ text: "$X $X", w: 3 }, "plain"], { X: many("v", 30) });
    const r = nai(b);
    expect(r.warnings.map((w) => w.code)).toContain("W_SAMPLED");
    const d = naiDistribution(r.text);
    // 되풀이 수를 줄이느라 2%까지 어긋날 수 있다
    expect(Math.abs(d.get("plain")! - 0.25)).toBeLessThan(0.0201);
    for (const k of d.keys()) expect(k).toMatch(/^(plain|v\d+ v\d+)$/);
    expect(nai(b).text).toBe(r.text);
  });
  test("개수 뽑기는 나란한 구간으로, 개수 기댓값은 그대로", () => {
    const r = nai(bundle({ items: many("v", 20), select: { count: [1, 3] } }));
    expect(r.warnings.map((w) => w.code)).toContain("W_COUNT");
    const sections = r.text.split("||").filter((s) => s.includes("|"));
    const present = sections.map((s) => s.split("|").filter((o) => o.includes("v")).length / s.split("|").length);
    expect(present.map((p) => p.toFixed(4))).toEqual(["1.0000", "0.6667", "0.3333"]);
  });
  test("꼭 나오는 개수의 구분자는 구간 밖에", () => {
    const list = many("v", 20).join("|");
    expect(text({ items: many("v", 20), select: { count: [2, 2] } })).toBe(`||${list}||, ||${list}||`);
  });
  test("가중치 비율이 크면 어림하고 어느 보기도 사라지지 않는다", () => {
    const r = nai(bundle([{ text: "a", w: 1_000_000 }, "b"]));
    expect(r.warnings.map((w) => w.code)).toContain("W_WEIGHT");
    expect(naiDistribution(r.text).get("b")).toBeCloseTo(0.02, 2);
    expect(r.text.length).toBeLessThan(250);
  });
  test("기하급수로 커지는 묶음은 멈춘다", () => {
    const subs: Docs = {};
    const names = "ABCDEFGHIJ".split("");
    names.forEach((n, i) => (subs[n] = [i === 9 ? "leaf" : `$${names[i + 1]} `.repeat(20)]));
    const t = Date.now();
    const r = toNaiPrompt(bundle(["$A"], subs));
    expect(r.ok ? "ok" : r.error.code).toBe("E_BUDGET");
    expect(Date.now() - t).toBeLessThan(5000);
  });
  // 결과에 글자를 거의 남기지 않으면서 일만 늘리는 묶음. 세지 않으면 끝나지 않거나 메모리가 모자란다
  const empties = "{" + "|".repeat(260_000) + "}";
  test.each<[string, unknown]>([
    ["합쳐져 사라지는 보기를 여러 번 참조", bundle(["$A ".repeat(9000)], { A: [empties] })],
    ["빠지는 긴 글을 여러 번 참조", bundle(["$A ".repeat(9000)], { A: [":|" + "a".repeat(125_000), ":|" + "b".repeat(125_000)] })],
    ["같은 문서를 여러 번 펼침", bundle(Array.from({ length: 5000 }, () => ({ ref: { wildcard: wid("A") }, spread: true })), { A: [empties] })],
  ])("결과가 짧아도 일이 많으면 멈춘다: %s", (_, b) => {
    const t = Date.now();
    const r = toNaiPrompt(b);
    expect(r.ok ? "ok" : r.error.code).toBe("E_BUDGET");
    expect(Date.now() - t).toBeLessThan(10_000);
  }, 30_000);
  test("긴 숫자에서 가중치 표기 검사가 느려지지 않는다", () => {
    const t = Date.now();
    expect(codes(["(a:" + "1".repeat(200_000)])).toEqual(["W_SIZE"]);
    expect(Date.now() - t).toBeLessThan(5000);
    for (const s of ["(a:1)", "(a:1.25)", "(a: .5 )"]) expect(codes([s]), s).toEqual(["W_COMFY"]);
    for (const s of ["(a:1.)", "(a:1.2.3)", "(a:b)", "a:1.2"]) expect(codes([s]), s).toEqual([]);
  });
});

describe("경고와 오류", () => {
  test("뜻이 바뀌는 글자", () => {
    expect(codes([":|", "\\{x\\}", "[y]", "(tag:1.2)", "<lora:a:1>", "l1\nl2"])).toEqual(["W_PIPE", "W_BRACKET", "W_BRACKET", "W_COMFY", "W_COMFY", "W_NEWLINE"]);
    expect(codes(["a \\(b\\)", "1.2::c::", "(d)"])).toEqual([]);
    expect(codes({ items: ["a", "b", "c"], select: { count: [1, 2], sep: " | " } })).toEqual(["W_SEP"]);
  });
  test("글자 | 가 든 태그가 다른 구간을 깨지 않는다", () => {
    const r = nai(bundle(["$X, $Y"], { X: [":|", "\\||/, smile", "o_o"], Y: ["red", "blue"] }));
    expect(r.text).toBe("|| smile|o_o||, ||red|blue||");
    expect(r.warnings.map((w) => w.code)).toEqual(["W_PIPE", "W_PIPE"]);
    expect(text(["a, \\||/, $Y"], { Y: ["red", "blue"] })).toBe("a, ||red|blue||");
    // 구간 밖의 | 하나는 NAI의 캐릭터 구분이라 남긴다
    expect(text(["2girls | girl, $Y"], { Y: ["red", "blue"] })).toBe("2girls | girl, ||red|blue||");
    expect(text({ items: ["a", "b", "c"], select: { count: [2, 2], sep: " | " } })).toBe("||a, b|a, c|b, a|b, c|c, a|c, b||");
  });
  test("위치는 하위 와일드카드와 항목, 같은 곳은 한 번", () => {
    expect(nai(bundle(["$X $X"], { X: ["ok", ":|"] })).warnings).toEqual([{ code: "W_PIPE", hash: "docX00000000", wildcard: wid("X"), item: "i1" }]);
  });
  test("전개할 수 없는 묶음은 그 오류", () => {
    const r = toNaiPrompt(bundle(["$Z"]));
    expect(r.ok ? "ok" : r.error.code).toBe("E_UNRESOLVED");
  });
});
