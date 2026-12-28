// 전개 상한 (SPEC 5절 maxEntries, maxLength). 정확히 세는지는 공통 테스트 세트 53~56이 본다.
// 여기서는 상한이 없으면 메모리가 모자라거나 몇 초~몇십 초 걸리던 묶음이 바로 멈추는지, 빠른 뽑기가 명세 그대로인지 본다.

import { describe, expect, test } from "vitest";
import { expand } from "../src/expand.ts";
import { toNaiPrompt } from "../src/export-nai.ts";
import { sampleIndices, sampleWithoutReplacement, SplitMix64 } from "../src/random.ts";

const SUB = "SSSSSSSSSSSS";
const item = (text: string, i = 0) => ({ id: "i" + i, text });
/** 하위를 n번 부르는 루트 */
const calls = (n: number, items: unknown[], select?: unknown) => ({
  format: 1,
  root: "root",
  lock: { [SUB]: "sub" },
  docs: { root: { schema: 1, items: [item(("${w:" + SUB + "}").repeat(n))] }, sub: { schema: 1, items, ...(select ? { select } : {}) } },
});
const many = (n: number) => Array.from({ length: n }, (_, i) => item("x" + i, i));
const code = (b: unknown) => {
  const r = expand(b, 0n);
  return r.ok ? "ok" : r.error.code;
};

describe("큰 묶음은 E_BUDGET으로 바로 멈춘다", () => {
  // 텍스트는 문서 저장 상한 256KB 안이다
  const cases: [string, unknown][] = [
    ["쉼표가 많은 26만 자 하위를 100번", calls(100, [item("a, ".repeat(87_000))])],
    ["항목 5,000개 하위를 9,000번", calls(9000, many(5000))],
    ["보기 26만 개 선택지를 9,000번", calls(9000, [item("{" + "|".repeat(260_000) + "}")])],
    ["선택지 13만 개를 9,000번", calls(9000, [item("{}".repeat(130_000))])],
    ["10만 자 구분자로 5,000개를", calls(1, many(5000), { count: [5000, 5000], sep: "s".repeat(100_000) })],
    ["5,000개를 모두 뽑는 하위를 190번", calls(190, many(5000), { count: [5000, 5000] })],
  ];
  test.each(cases)("%s", (_, b) => {
    const t = performance.now();
    expect(code(b)).toBe("E_BUDGET");
    // 상한이 없으면 짧은 것도 4초를 넘는다. 느린 컴퓨터를 봐서 넉넉히 둔다
    expect(performance.now() - t).toBeLessThan(4000);
  });

  test("toNaiPrompt는 사전 검사에서 전개하지 않는다", () => {
    for (const b of [cases[0]![1], cases[1]![1]]) {
      const t = performance.now();
      const r = toNaiPrompt(b);
      expect(r.ok ? "ok" : r.error.code).toBe("E_BUDGET");
      expect(performance.now() - t).toBeLessThan(4000);
    }
    // 전개 상한은 넘지만 변환은 되는 묶음: 빈 항목 5,000개를 모두 뽑는 하위를 190번
    const empty = calls(190, Array.from({ length: 5000 }, (_, i) => item("", i)), { count: [5000, 5000] });
    expect(code(empty)).toBe("E_BUDGET");
    expect(toNaiPrompt(empty)).toMatchObject({ ok: true, text: "" });
  });
});

test("저장할 수 있는 가장 큰 문서 하나는 전개된다", () => {
  const all = expand(calls(1, many(5000), { count: [5000, 5000] }), 0n);
  expect(all.ok && all.text.split(", ").length).toBe(5000);
  expect(code(calls(1, [item("a, ".repeat(87_000))]))).toBe("ok");
});

describe("sampleIndices", () => {
  const rng = new SplitMix64(1n);
  const below = (n: number) => Number(rng.next() % BigInt(n));
  test("sampleWithoutReplacement와 결과도, 쓴 난수도 같다", () => {
    for (let c = 0; c < 400; c++) {
      const n = 1 + below(c % 4 === 0 ? 300 : 40);
      const max = [1, 3, 1_000_000, 2 ** 52][c % 4]!; // 마지막은 합이 2^53을 넘어 BigInt로 간다
      const weights = Array.from({ length: n }, () => 1 + below(max));
      const k = below(n + 3);
      const a = new SplitMix64(BigInt(c));
      const b = new SplitMix64(BigInt(c));
      expect(sampleIndices(a, weights, k)).toEqual(sampleWithoutReplacement(b, weights.map(BigInt), k));
      expect(a.next()).toBe(b.next());
    }
  });
  test("가중치 0은 뽑히지 않는다", () => {
    const weights = Array.from({ length: 100 }, (_, i) => (i % 3 === 0 ? 5 : 0));
    for (const k of [1, 10, 34]) {
      expect(sampleIndices(new SplitMix64(7n), weights, k)).toEqual(sampleWithoutReplacement(new SplitMix64(7n), weights.map(BigInt), k));
    }
  });
});
