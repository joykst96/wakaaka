// 고정 분류 (DESIGN 3절, 2026-11-03 확정, 성인 2026-11-12). ID는 DB에 저장되므로 한 번 정한 ID는 바꾸지 않고,
// 새 분류는 다음 번호를 쓴다(API CATEGORY_MAX도 같이 올린다). 배열 순서는 화면 표시 순서라 ID 순서와 다를 수 있다.
// 이름은 문구 파일(M.categories)에 있다.

import { M } from "../i18n/index.ts";

const ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 13] as const satisfies ReadonlyArray<keyof typeof M.categories>;

export const CATEGORIES: ReadonlyArray<{ id: number; label: string }> = ORDER.map((id) => ({ id, label: M.categories[id] }));

export const categoryLabel = (id: number) => CATEGORIES.find((c) => c.id === id)?.label ?? String(id);
