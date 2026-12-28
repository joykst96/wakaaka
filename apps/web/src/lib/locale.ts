// 화면 언어 고르기 (DESIGN 10절 "화면 문구와 로케일"). 기억한 값(localStorage)이 있으면 그것, 없으면 브라우저 언어를 따른다.
// 문구 파일을 가져오지 않는다(i18n/index.ts가 이 파일을 쓴다).

import type { KeyValueStore } from "./drafts.ts";

export type Locale = "ko" | "en";
export const LOCALE_KEY = "wakaaka:locale";

const isLocale = (v: unknown): v is Locale => v === "ko" || v === "en";

function store(): KeyValueStore | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** 기억한 언어. 없거나 이상한 값이면 null(브라우저 언어를 따른다) */
export function loadLocale(s: KeyValueStore | null = store()): Locale | null {
  try {
    const v = s?.getItem(LOCALE_KEY);
    return isLocale(v) ? v : null;
  } catch {
    return null;
  }
}

/** 기억했으면 true. 저장이 막히면 false(새로 고쳐도 언어가 바뀌지 않는다) */
export function saveLocale(l: Locale, s: KeyValueStore | null = store()): boolean {
  try {
    if (!s) return false;
    s.setItem(LOCALE_KEY, l);
    return true;
  } catch {
    return false;
  }
}

/** 쓸 언어: 기억한 값, 없으면 브라우저 언어 목록에서 먼저 나오는 한국어나 영어, 둘 다 없으면 영어 */
export function pickLocale(saved: Locale | null, languages: readonly string[]): Locale {
  return saved ?? languages.map((l) => l.toLowerCase().split("-")[0]).find(isLocale) ?? "en";
}

export const nextLocale = (l: Locale): Locale => (l === "ko" ? "en" : "ko");
