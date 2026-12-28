// 머리줄 언어 전환 버튼 (DESIGN 10절 "언어 전환 버튼"). 문구는 페이지를 열 때 정해지므로 기억하고 새로 고친다.
// 저장 안 한 탭이 있으면 새로 고치기 전에 브라우저가 묻는다(router의 useLeaveWarning).

import { LOCALE, M } from "../i18n/index.ts";
import { nextLocale, saveLocale } from "../lib/locale.ts";
import { useToast } from "./Toast.tsx";

export function LocaleToggle() {
  const toast = useToast();
  const next = nextLocale(LOCALE);
  const toggle = () => {
    if (saveLocale(next)) location.reload();
    else toast({ kind: "error", text: M.locale.blocked });
  };
  return (
    <button type="button" className="btn btn-ghost btn-sm" lang={next} onClick={toggle} title={M.locale.title}>
      {M.locale.button}
    </button>
  );
}
