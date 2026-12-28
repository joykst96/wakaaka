// 둘러보기 (DESIGN 11절): 검색창, 분류 칩, 인기순(기본)·최신순, 고정 필터(전체·고정만·고정 빼고), 카드 목록. 로그인 없이 보인다. 가져온 복사본은 API가 뺀다.

import { useEffect, useState } from "react";
import { primeMeta } from "../app/cache.ts";
import { Link } from "../app/router.tsx";
import { FixedBadge } from "../components/FixedBadge.tsx";
import { TagHoverText } from "../components/TagHover.tsx";
import { api, type Card } from "../lib/api.ts";
import { CATEGORIES, categoryLabel } from "../lib/categories.ts";
import { M } from "../i18n/index.ts";

export function ExplorePage() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [cats, setCats] = useState<number[]>([]);
  const [sort, setSort] = useState<"popular" | "recent">("popular");
  /** 고정 필터: null 전체, true 고정만, false 고정 빼고 (DESIGN 11절 "고정 배지") */
  const [fixed, setFixed] = useState<boolean | null>(null);
  const [cards, setCards] = useState<Card[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    let live = true;
    setCards(null);
    setError(null);
    api
      .explore({ q: query, cat: cats, sort, fixed })
      .then((r) => {
        if (!live) return;
        primeMeta(r.wildcards);
        setCards(r.wildcards);
        setNext(r.nextOffset);
      })
      .catch((e) => live && setError(String(e.message ?? e)));
    return () => {
      live = false;
    };
  }, [query, cats, sort, fixed]);

  const more = async () => {
    if (next === null) return;
    const r = await api.explore({ q: query, cat: cats, sort, fixed, offset: next });
    primeMeta(r.wildcards);
    setCards((c) => [...(c ?? []), ...r.wildcards]);
    setNext(r.nextOffset);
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
      {cards === null && !error && <p className="text-muted">{M.common.loading}</p>}
      {cards?.length === 0 && <p className="text-muted">{M.explore.noMatch}</p>}
      <CardGrid cards={cards ?? []} showOrigin />
      {next !== null && (
        <button type="button" className="btn btn-secondary" onClick={() => void more()}>
          {M.explore.more}
        </button>
      )}
    </div>
  );
}

export function CardGrid({ cards, showOrigin }: { cards: Card[]; showOrigin?: boolean }) {
  return (
    <ul className="card-grid">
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
