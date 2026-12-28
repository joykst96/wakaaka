// 화면 문구와 로케일 (DESIGN 10절 "화면 문구와 로케일"). 화면 코드는 문구를 직접 쓰지 않고 M에서 읽는다.
// 언어는 페이지를 열 때 한 번 정한다. 모듈을 읽을 때 M의 값을 가져다 두는 곳(분류, 가이드 등)이 있기 때문이다.

import { ko } from "./ko.ts";

/** 문구 파일의 모양. 다른 언어도 이 타입을 따른다 */
export type Messages = typeof ko;

export const M: Messages = ko;

/** 날짜와 숫자 표기에 쓰는 로케일(BCP 47) */
const INTL_LOCALE = "ko-KR";

export const formatDateTime = (iso: string): string => new Date(iso).toLocaleString(INTL_LOCALE);
export const formatNumber = (n: number): string => n.toLocaleString(INTL_LOCALE);
