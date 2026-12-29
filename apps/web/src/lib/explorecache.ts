// 둘러보기 목록의 기억 (DESIGN 11절 "둘러보기 목록 전환"). 조건마다 첫 쪽을 두고, 같은 조건의 요청은 합친다.

import type { Card } from "./api.ts";

export type ExploreSort = "popular" | "recent";
export interface ExploreQuery {
  q: string;
  cat: readonly number[];
  sort: ExploreSort;
  fixed: boolean | null;
}
export interface ExploreList {
  wildcards: Card[];
  nextOffset: number | null;
}

/** 기억하는 조건 수. 넘으면 오래 안 쓴 것부터 버린다 */
export const EXPLORE_CACHE_MAX = 30;

/** 같은 목록이 나오는 조건은 같은 키. 분류는 고른 순서와 무관하다 */
export function exploreKey(x: ExploreQuery): string {
  return JSON.stringify([x.q, [...x.cat].sort((a, b) => a - b), x.sort, x.fixed]);
}

/** 첫 화면(검색어·필터 없음)에서 미리 받아 둘 다른 쪽 정렬. 검색·필터가 있으면 null */
export function otherSort(x: ExploreQuery): ExploreQuery | null {
  if (x.q !== "" || x.cat.length > 0 || x.fixed !== null) return null;
  return { ...x, sort: x.sort === "popular" ? "recent" : "popular" };
}

export function sameList(a: ExploreList, b: ExploreList): boolean {
  return a.nextOffset === b.nextOffset && JSON.stringify(a.wildcards) === JSON.stringify(b.wildcards);
}

export function createExploreCache(fetchList: (x: ExploreQuery) => Promise<ExploreList>, max = EXPLORE_CACHE_MAX) {
  const lists = new Map<string, ExploreList>();
  let inflight = new Map<string, Promise<ExploreList>>();

  return {
    /** 기억한 첫 쪽. 없으면 undefined */
    peek(x: ExploreQuery): ExploreList | undefined {
      return lists.get(exploreKey(x));
    },
    /** 서버에서 첫 쪽을 받아 기억한다. 같은 조건의 요청이 가는 중이면 그것을 같이 기다린다 */
    load(x: ExploreQuery): Promise<ExploreList> {
      const key = exploreKey(x);
      const running = inflight.get(key);
      if (running) return running;
      // clear()가 inflight를 새 Map으로 바꾸므로, 비우기 전에 보낸 요청은 mine과 달라 기억되지 않는다
      const mine = inflight;
      const p = fetchList(x)
        .then((r) => {
          if (mine === inflight) {
            lists.delete(key);
            lists.set(key, r);
            for (const k of lists.keys()) {
              if (lists.size <= max) break;
              lists.delete(k);
            }
          }
          return r;
        })
        .finally(() => mine.delete(key));
      mine.set(key, p);
      return p;
    },
    clear(): void {
      lists.clear();
      inflight = new Map();
    },
  };
}
