// 화면 언어 고르기 (DESIGN 10절 "화면 문구와 로케일"): 기억한 값 읽고 쓰기, 쓸 언어 정하기.

import { describe, expect, test } from "vitest";
import { LOCALE } from "../src/i18n/index.ts";
import { loadLocale, LOCALE_KEY, nextLocale, pickLocale, saveLocale } from "../src/lib/locale.ts";

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe("언어", () => {
  test("기억한 값이 브라우저 언어보다 앞선다", () => {
    expect(pickLocale("en", ["ko-KR"])).toBe("en");
    expect(pickLocale("ko", ["en-US"])).toBe("ko");
  });
  test("기억한 값이 없으면 목록에서 먼저 나오는 한국어나 영어, 둘 다 없으면 영어", () => {
    expect(pickLocale(null, ["ko-KR", "en-US"])).toBe("ko");
    expect(pickLocale(null, ["en-GB", "ko"])).toBe("en");
    expect(pickLocale(null, ["ja", "KO"])).toBe("ko");
    expect(pickLocale(null, ["ja-JP", "fr"])).toBe("en");
    expect(pickLocale(null, ["kok-IN"])).toBe("en"); // 콘칸어는 한국어가 아니다
    expect(pickLocale(null, [])).toBe("en");
  });
  test("저장하고 읽기, 이상한 값은 무시", () => {
    const s = mem();
    expect(loadLocale(s)).toBeNull();
    expect(saveLocale("en", s)).toBe(true);
    expect(s.getItem(LOCALE_KEY)).toBe("en");
    expect(loadLocale(s)).toBe("en");
    s.setItem(LOCALE_KEY, "toString");
    expect(loadLocale(s)).toBeNull();
  });
  test("저장이 막히면 false이고 던지지 않는다", () => {
    const broken = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); }, removeItem: () => {} };
    expect(loadLocale(broken)).toBeNull();
    expect(saveLocale("en", broken)).toBe(false);
    expect(saveLocale("en", null)).toBe(false);
  });
  test("전환, 브라우저 밖에서는 한국어", () => {
    expect(nextLocale("ko")).toBe("en");
    expect(nextLocale("en")).toBe("ko");
    expect(LOCALE).toBe("ko");
  });
});
