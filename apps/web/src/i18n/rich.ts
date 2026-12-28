// 요소가 든 문장. 문장을 통째로 문구 파일에 두고, 링크나 code 같은 요소는 값으로 끼운다.
//   needLogin: (link: Slot) => rich`${link("로그인")}하세요.`
// 글자는 React가 이스케이프한다(HTML 문자열을 만들지 않는다, DESIGN 9절 7항).

import { createElement, Fragment, type ReactNode } from "react";

/** 문장 안의 글자를 요소로 감싸는 함수 */
export type Slot = (text: string) => ReactNode;

export function rich(strings: TemplateStringsArray, ...parts: ReactNode[]): ReactNode {
  return createElement(Fragment, null, ...strings.flatMap((s, i) => (i < parts.length ? [s, parts[i]] : [s])));
}
