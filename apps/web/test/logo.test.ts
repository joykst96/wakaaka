// 화면의 로고와 파비콘은 docs/logo 원본과 같은 도형이다 (DESIGN 10절 "로고")

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Logo } from "../src/components/Logo.tsx";
import { M } from "../src/i18n/index.ts";

const read = (path: string): string => readFileSync(join(import.meta.dirname, "../../..", path), "utf8");
const shapes = (svg: string): string[] => [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]!);

describe("로고", () => {
  test("머리줄 로고는 docs/logo의 한국어 로고와 도형이 같다", () => {
    const html = renderToStaticMarkup(createElement(Logo));
    expect(html).toContain(`aria-label="${M.common.appName}"`);
    expect(shapes(html)).toHaveLength(7);
    expect(shapes(html)).toEqual(shapes(read("docs/logo/logo-ko-light.svg")));
  });

  test("영문 글자도 원본과 같다", () => {
    const code = read("apps/web/src/components/Logo.tsx");
    const en = shapes(read("docs/logo/logo-en-light.svg"));
    expect(en).toHaveLength(9);
    for (const d of en) expect(code).toContain(d);
  });

  test("파비콘은 원본과 같고 index.html이 부른다", () => {
    expect(read("apps/web/public/favicon.svg")).toBe(read("docs/logo/favicon.svg"));
    expect(read("apps/web/index.html")).toContain('<link rel="icon" href="/favicon.svg" type="image/svg+xml" />');
  });
});
