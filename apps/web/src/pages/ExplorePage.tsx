// 둘러보기 (DESIGN 11절): 검색창, 분류 칩, 인기순(기본)·최신순, 고정 필터(전체·고정만·고정 빼고), 카드 목록. 로그인 없이 보인다. 가져온 복사본은 API가 뺀다.

import { useEffect, useState } from "react";
import { exploreLists, primeMeta } from "../app/cache.ts";
import { Link } from "../app/router.tsx";
import { FixedBadge } from "../components/FixedBadge.tsx";
import { TagHoverText } from "../components/TagHover.tsx";
import { api, type Card } from "../lib/api.ts";
import { CATEGORIES, categoryLabel } from "../lib/categories.ts";
import { exploreKey, otherSort, sameList, type ExploreList, type ExploreSort } from "../lib/explorecache.ts";
import { M } from "../i18n/index.ts";

/** 화면에 있는 카드. key는 이 카드를 받은 조건이라, 새 조건의 응답을 기다리는 동안은 지금 조건과 다르다 */
interface Shown extends ExploreList {
  key: string;
  /** "더 보기"를 눌렀다. 뒤에서 다시 받은 첫 쪽으로 덮지 않는다 */
  extended: boolean;
}

/** 이보다 오래 기다리면 이전 카드를 흐리게 한다(ms) */
const SLOW = 250;

export function ExplorePage() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [cats, setCats] = useState<number[]>([]);
  const [sort, setSort] = useState<ExploreSort>("popular");
  /** 고정 필터: null 전체, true 고정만, false 고정 빼고 (DESIGN 11절 "고정 배지") */
  const [fixed, setFixed] = useState<boolean | null>(null);
  const [shown, setShown] = useState<Shown | null>(() => {
    const x = { q: query, cat: cats, sort, fixed };
    const hit = exploreLists.peek(x);
    return hit ? { ...hit, key: exploreKey(x), extended: false } : null;
  });
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    let live = true;
    const x = { q: query, cat: cats, sort, fixed };
    const key = exploreKey(x);
    const hit = exploreLists.peek(x);
    if (hit) setShown((s) => (s?.key === key ? s : { ...hit, key, extended: false }));
    setError(null);
    setSlow(false);
    const t = setTimeout(() => setSlow(true), SLOW);
    exploreLists
      .load(x)
      .then((r) => {
        if (!live) return;
        setShown((s) => (s?.key === key && (s.extended || sameList(s, r)) ? s : { ...r, key, extended: false }));
        const other = otherSort(x);
        if (other && !exploreLists.peek(other)) exploreLists.load(other).catch(() => {});
      })
      .catch((e) => {
        // 기억한 목록을 보이고 있으면 그대로 둔다. 아니면 이전 조건의 카드라 지운다
        if (!live || hit) return;
        setShown(null);
        setError(String(e.message ?? e));
      });
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [query, cats, sort, fixed]);

  const key = exploreKey({ q: query, cat: cats, sort, fixed });
  /** 이전 조건의 카드를 보이면서 새 목록을 기다리는 중 */
  const waiting = shown !== null && shown.key !== key;
  const cards = shown?.wildcards ?? [];
  const next = shown?.nextOffset ?? null;

  const more = async () => {
    if (next === null || waiting) return;
    setShown((s) => (s?.key === key ? { ...s, extended: true } : s));
    const r = await api.explore({ q: query, cat: cats, sort, fixed, offset: next });
    primeMeta(r.wildcards);
    // 기다리는 사이 조건이 바뀌었거나 이미 붙인 쪽이면 버린다
    setShown((s) => (s?.key === key && s.nextOffset === next ? { key, extended: true, wildcards: [...s.wildcards, ...r.wildcards], nextOffset: r.nextOffset } : s));
  };

  return (
    <div className="page">
      <h1 className="page-title">{M.common.explore}</h1>
      <div className="explore-controls">
        <input className="input" type="search" placeholder={M.explore.searchPlaceholder} aria-label={M.common.search} value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} />
        <div className="chip-group" role="group" aria-label={M.explore.sort}>
          <button type="button" className="chip" aria-pressed={sort === "popular"} onClick={() => setSort("popular")}>
            {M.explore.popular}
          </button>
          <button type="button" className="chip" aria-pressed={sort === "recent"} onClick={() => setSort("recent")}>
            {M.explore.recent}
          </button>
        </div>
        <div className="chip-group" role="group" aria-label={M.fixed.name}>
          <button type="button" className="chip" aria-pressed={fixed === null} onClick={() => setFixed(null)}>
            {M.common.all}
          </button>
          <button type="button" className="chip" aria-pressed={fixed === true} onClick={() => setFixed(true)}>
            <FixedBadge decorative />
            {M.fixed.only}
          </button>
          <button type="button" className="chip" aria-pressed={fixed === false} onClick={() => setFixed(false)}>
            {M.fixed.exclude}
          </button>
        </div>
      </div>
      <div className="chip-group" role="group" aria-label={M.common.category}>
        {CATEGORIES.map((c) => (
          <button key={c.id} type="button" className="chip" aria-pressed={cats.includes(c.id)} onClick={() => setCats(cats.includes(c.id) ? cats.filter((x) => x !== c.id) : [...cats, c.id])}>
            {c.label}
          </button>
        ))}
      </div>
      {error && <p className="text-danger">{error}</p>}
      {!error && cards.length === 0 && <p className="text-muted">{shown === null || waiting ? M.common.loading : M.explore.noMatch}</p>}
      <CardGrid cards={cards} showOrigin busy={waiting && slow} />
      {next !== null && (
        <button type="button" className="btn btn-secondary" disabled={waiting} onClick={() => void more()}>
          {M.explore.more}
        </button>
      )}
    </div>
  );
}

/** busy: 새 목록이 늦어 이전 카드를 보이는 중(흐리게) */
export function CardGrid({ cards, showOrigin, busy }: { cards: Card[]; showOrigin?: boolean; busy?: boolean }) {
  return (
    <ul className="card-grid" aria-busy={busy || undefined}>
      {cards.map((c) => (
        <li key={c.id} className="panel card">
          <div className="card-head">
            <Link to={{ name: "wildcard", id: c.id }} className="card-name">
              {c.name}
            </Link>
            {c.fixed && <FixedBadge />}
            <span className="card-likes" title={M.common.like}>
              {c.liked ? "♥" : "♡"} {c.likes}
            </span>
          </div>
          <div className="card-meta text-muted">
            <Link to={{ name: "user", username: c.owner }}>{c.owner}</Link>
            {showOrigin && c.forkedFrom && <> · {M.explore.importedFrom(c.forkedFrom.owner ?? "?")}</>}
          </div>
          {c.description && <p className="card-desc">{c.description}</p>}
          {c.categories.length > 0 && (
            <div className="chip-group">
              {c.categories.map((x) => (
                <span key={x} className="badge">
                  {categoryLabel(x)}
                </span>
              ))}
            </div>
          )}
          {/* 태그 정보 호버와 겹치지 않게 title(예시 출력, seed 0)은 두지 않는다 */}
          {c.example !== null && <p className="card-example">{c.example === "" ? M.common.emptyResult : <TagHoverText text={c.example} />}</p>}
        </li>
      ))}
    </ul>
  );
}
