// 화면 문구는 문구 파일(src/i18n)에만 둔다 (DESIGN 10절 "화면 문구와 로케일"). 주석과 정규식은 보지 않는다.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseSync } from "vite";
import { describe, expect, test } from "vitest";
import { en } from "../src/i18n/en.ts";
import { ko } from "../src/i18n/ko.ts";
import { rich } from "../src/i18n/rich.ts";

const SRC = join(import.meta.dirname, "../src");
const HANGUL = /[가-힣]/;

/** 소스의 문자열, 템플릿, JSX 글자 가운데 한글이 든 것: "줄: 글" */
function hangulStrings(file: string, code: string): string[] {
  const { program, errors } = parseSync(file, code);
  if (errors.length > 0) throw new Error(`${file}: ${errors[0]!.message}`);
  const out: string[] = [];
  const visit = (n: unknown): void => {
    if (Array.isArray(n)) return n.forEach(visit);
    if (typeof n !== "object" || n === null) return;
    const node = n as { type?: string; value?: unknown; start: number };
    const text = node.type === "TemplateElement" ? (node.value as { raw: string }).raw : node.type === "Literal" || node.type === "JSXText" ? node.value : null;
    if (typeof text === "string" && HANGUL.test(text)) out.push(`${code.slice(0, node.start).split("\n").length}: ${text.trim()}`);
    Object.values(n).forEach(visit);
  };
  visit(program);
  return out;
}

describe("화면 문구", () => {
  test("검사기가 문자열·템플릿·JSX 글자·속성을 잡고 주석과 정규식은 넘어간다", () => {
    const code = 'const a = "가";\nconst b = `나${a}`;\n// 주석\nconst c = <p title="다">라 {a}</p>;\nconst d = /[가-힣]/;\n';
    expect(hangulStrings("x.tsx", code)).toEqual(["1: 가", "2: 나", "4: 다", "4: 라"]);
  });

  test("src/i18n 밖에는 한글 문구가 없다", () => {
    const files = readdirSync(SRC, { recursive: true, encoding: "utf8" })
      .map((f) => f.replaceAll("\\", "/"))
      .filter((f) => /\.tsx?$/.test(f) && !f.startsWith("i18n/"));
    expect(files.length).toBeGreaterThan(40);
    expect(files.flatMap((f) => hangulStrings(f, readFileSync(join(SRC, f), "utf8")).map((s) => `${f}:${s}`))).toEqual([]);
  });

  test("rich: 글자는 이스케이프하고 요소는 그 자리에 끼운다", () => {
    const code = (s: string): ReactNode => createElement("code", null, s);
    expect(renderToStaticMarkup(rich`<b> ${code("a<b")}는 ${3}개, ${code("*")}.`)).toBe("&lt;b&gt; <code>a&lt;b</code>는 3개, <code>*</code>.");
  });
});

/** 문구 파일의 끝 값: "common.close" → 글 또는 함수 */
function leaves(o: object, path = ""): Map<string, unknown> {
  return new Map(Object.entries(o).flatMap(([k, v]) => (typeof v === "object" && v !== null && !Array.isArray(v) ? [...leaves(v, path + k + ".")] : [[path + k, v] as const])));
}

/** 함수가 본문에서 쓰는 인자의 차례 번호 */
function usedParams(fn: Function): number[] {
  const [, params, body] = /^\(?([^)=]*)\)?\s*=>([\s\S]*)$/.exec(fn.toString())!;
  return params!.split(",").flatMap((p, i) => (new RegExp(`\\b${p.trim()}\\b`).test(body!) ? [i] : []));
}

describe("영어 문구", () => {
  const k = leaves(ko);
  const e = leaves(en);

  test("한국어와 같은 키를 갖고 빈 글이 없다", () => {
    expect([...e.keys()].sort()).toEqual([...k.keys()].sort());
    expect([...e].filter(([, v]) => v === "" || (Array.isArray(v) && v.includes(""))).map(([p]) => p)).toEqual([]);
  });

  test("한국어 문구가 쓰는 인자를 모두 쓴다", () => {
    const fns = [...k].filter(([, v]) => typeof v === "function");
    expect(fns.length).toBeGreaterThan(40);
    expect(usedParams((a: string, b: string) => `${b}`)).toEqual([1]);
    for (const [p, v] of fns) expect([p, usedParams(e.get(p) as Function)]).toEqual([p, usedParams(v as Function)]);
  });

  test("언어 전환 버튼 말고는 한글이 없다", () => {
    const found = hangulStrings("en.ts", readFileSync(join(SRC, "i18n/en.ts"), "utf8")).map((s) => s.replace(/^\d+: /, ""));
    expect(found).toEqual([en.locale.button, en.locale.title]);
    expect(hangulStrings("en-guide.ts", readFileSync(join(SRC, "i18n/en-guide.ts"), "utf8"))).toEqual([]);
  });

  test.each(["ko", "en"] as const)("%s 가이드: 백틱이 짝이 맞고 주석 예시는 #로 시작한다", (l) => {
    const steps = { ko, en }[l].guide.steps;
    const texts = [...leaves(steps)].filter(([p]) => !p.endsWith("commentLine")).flatMap(([, v]) => v as string | string[]);
    expect(texts.filter((t) => t.split("`").length % 2 === 0)).toEqual([]);
    expect(steps.escape.commentLine.startsWith("#")).toBe(true);
  });

  test("가이드의 코드 표기가 한국어와 같다", () => {
    const codes = (v: unknown) => [v].flat().flatMap((t) => (t as string).split("`").filter((_, i) => i % 2 === 1)).map((c) => c.replace("이름", "name").replace("정수", "number")).sort();
    for (const [p, v] of k) if (p.startsWith("guide.steps.") && !p.endsWith("commentLine")) expect([p, codes(e.get(p))]).toEqual([p, codes(v)]);
  });
});
