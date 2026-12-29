// 둘러보기 목록의 기억 (DESIGN 11절 "둘러보기 목록 전환")

import { describe, expect, test } from "vitest";
import type { Card } from "../src/lib/api.ts";
import { createExploreCache, exploreKey, otherSort, sameList, type ExploreList, type ExploreQuery } from "../src/lib/explorecache.ts";

const base: ExploreQuery = { q: "", cat: [], sort: "popular", fixed: null };
const recent: ExploreQuery = { ...base, sort: "recent" };

const card = (id: string, likes = 0): Card => ({
  id,
  name: `이름 ${id}`,
  owner: "wakaaka",
  version: 1,
  hash: "h" + id,
  categories: [11],
  likes,
  description: "",
  example: "long hair",
  fixed: false,
  forkedFrom: null,
  createdAt: "2026-12-29T00:00:00.000Z",
  updatedAt: "2026-12-29T00:00:00.000Z",
  liked: false,
  favorited: false,
});
const list = (...cards: Card[]): ExploreList => ({ wildcards: cards, nextOffset: null });

/** 응답을 손으로 보내는 가짜 서버 */
function server() {
  const calls: Array<{ x: ExploreQuery; ok(r: ExploreList): void; fail(e: Error): void }> = [];
  const fetchList = (x: ExploreQuery) => new Promise<ExploreList>((ok, fail) => calls.push({ x, ok, fail }));
  return { calls, fetchList };
}

describe("키", () => {
  test("분류는 고른 순서와 무관하고, 다른 조건은 다른 키", () => {
    expect(exploreKey({ ...base, cat: [11, 2] })).toBe(exploreKey({ ...base, cat: [2, 11] }));
    const xs: ExploreQuery[] = [base, recent, { ...base, q: "a" }, { ...base, cat: [1] }, { ...base, cat: [1, 2] }, { ...base, cat: [12] }, { ...base, fixed: true }, { ...base, fixed: false }];
    expect(new Set(xs.map(exploreKey)).size).toBe(xs.length);
  });

  test("미리 받기는 검색어와 필터가 없을 때만", () => {
    expect(otherSort(base)).toEqual(recent);
    expect(otherSort(recent)).toEqual(base);
    expect(otherSort({ ...base, q: "a" })).toBeNull();
    expect(otherSort({ ...base, cat: [1] })).toBeNull();
    expect(otherSort({ ...base, fixed: false })).toBeNull();
  });

  test("같은 목록 비교: 순서, 좋아요 수, 다음 쪽", () => {
    expect(sameList(list(card("a"), card("b")), list(card("a"), card("b")))).toBe(true);
    expect(sameList(list(card("a"), card("b")), list(card("b"), card("a")))).toBe(false);
    expect(sameList(list(card("a")), list(card("a", 1)))).toBe(false);
    expect(sameList(list(card("a")), { ...list(card("a")), nextOffset: 30 })).toBe(false);
  });
});

describe("기억", () => {
  test("받은 뒤에는 바로 꺼내고, 다시 받으면 새것으로 바뀐다", async () => {
    const s = server();
    const c = createExploreCache(s.fetchList);
    expect(c.peek(base)).toBeUndefined();
    const p = c.load(base);
    s.calls[0]!.ok(list(card("a")));
    await p;
    expect(c.peek(base)).toEqual(list(card("a")));
    expect(c.peek(recent)).toBeUndefined();
    const p2 = c.load(base);
    expect(s.calls).toHaveLength(2);
    expect(c.peek(base)).toEqual(list(card("a")));
    s.calls[1]!.ok(list(card("a", 1)));
    await p2;
    expect(c.peek(base)).toEqual(list(card("a", 1)));
  });

  test("가는 중인 같은 조건의 요청은 합친다", async () => {
    const s = server();
    const c = createExploreCache(s.fetchList);
    const p = [c.load(recent), c.load({ ...recent })];
    expect(s.calls).toHaveLength(1);
    s.calls[0]!.ok(list(card("a")));
    expect(await Promise.all(p)).toEqual([list(card("a")), list(card("a"))]);
  });

  test("실패는 기억하지 않고, 있던 목록은 남고, 다시 물을 수 있다", async () => {
    const s = server();
    const c = createExploreCache(s.fetchList);
    const p = c.load(base);
    s.calls[0]!.ok(list(card("a")));
    await p;
    const bad = c.load(base);
    s.calls[1]!.fail(new Error("끊김"));
    await expect(bad).rejects.toThrow("끊김");
    expect(c.peek(base)).toEqual(list(card("a")));
    void c.load(base);
    expect(s.calls).toHaveLength(3);
  });

  test("비우기 전에 보낸 요청의 응답은 기억하지 않는다", async () => {
    const s = server();
    const c = createExploreCache(s.fetchList);
    const old = c.load(base);
    c.clear();
    // 같은 조건이라도 옛 요청과 합치지 않는다
    const now = c.load(base);
    expect(s.calls).toHaveLength(2);
    s.calls[1]!.ok(list(card("new")));
    await now;
    s.calls[0]!.ok(list(card("old")));
    expect(await old).toEqual(list(card("old")));
    expect(c.peek(base)).toEqual(list(card("new")));
    c.clear();
    expect(c.peek(base)).toBeUndefined();
  });

  test("상한을 넘으면 오래전에 받은 것부터 버린다", async () => {
    const c = createExploreCache(async (x) => list(card(x.q)), 2);
    for (const q of ["a", "b", "a", "c"]) await c.load({ ...base, q });
    expect(c.peek({ ...base, q: "b" })).toBeUndefined();
    expect(c.peek({ ...base, q: "a" })).toBeDefined();
    expect(c.peek({ ...base, q: "c" })).toBeDefined();
  });
});
