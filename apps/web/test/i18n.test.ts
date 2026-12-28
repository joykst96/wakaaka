// 화면 문구는 문구 파일(src/i18n)에만 둔다 (DESIGN 10절 "화면 문구와 로케일"). 주석과 정규식은 보지 않는다.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseSync } from "vite";
import { describe, expect, test } from "vitest";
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
