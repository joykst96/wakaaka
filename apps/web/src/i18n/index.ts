// 화면 문구와 로케일 (DESIGN 10절 "화면 문구와 로케일"). 화면 코드는 문구를 직접 쓰지 않고 M에서 읽는다.
// 언어는 페이지를 열 때 한 번 정한다. 모듈을 읽을 때 M의 값을 가져다 두는 곳(분류, 가이드 등)이 있기 때문이다.

import { loadLocale, pickLocale, type Locale } from "../lib/locale.ts";
import { en } from "./en.ts";
import { ko, type Messages } from "./ko.ts";

/** 지금 언어. 브라우저 밖(테스트)에서는 기준 문구인 한국어 */
export const LOCALE: Locale = typeof document === "undefined" ? "ko" : pickLocale(loadLocale(), navigator.languages);

const MESSAGES: Record<Locale, Messages> = { ko, en };
export const M: Messages = MESSAGES[LOCALE];

/** 날짜와 숫자 표기에 쓰는 로케일(BCP 47) */
const INTL_LOCALE = { ko: "ko-KR", en: "en-US" }[LOCALE];

export const formatDateTime = (iso: string): string => new Date(iso).toLocaleString(INTL_LOCALE);
export const formatNumber = (n: number): string => n.toLocaleString(INTL_LOCALE);
