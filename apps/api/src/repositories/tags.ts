// 태그 DB SQL (DESIGN 6절, 7절 "태그 자동완성"). 모든 값은 바인딩한다. LIKE 패턴은 서비스가 이스케이프해서 넘긴다.
// 접두 패턴은 매개변수 그대로 LIKE에 넘긴다. CTE의 값으로 넘기면 플래너가 접두 색인을 못 쓴다(NOTES Phase 5 실측).

import { sql } from "kysely";
import type { Db } from "../db/connect.ts";

export interface TagInsert {
  name: string;
  category: number;
  postCount: number;
  description: string;
  body: string;
  keywords: string[];
  otherNames: string[];
  majorCategory: string | null;
  minorCategory: string | null;
  nameKey: string;
  koText: string;
  /** 영어 설명. 없으면 빈 글 */
  bodyEn: string;
}

/** 배열 안의 배열은 unnest가 펼쳐 버리므로 U+001F로 이어 보낸다. 가져오기가 C0 제어문자를 거부하므로 겹치지 않는다 */
const US = "\x1f";

export async function lastImport(db: Db) {
  return db.selectFrom("tag_import").selectAll().orderBy("id", "desc").limit(1).executeTakeFirst();
}

/**
 * 가져오기는 새 표(`tag_next`, `tag_keyword_next`)에 넣고 마지막에 이름을 바꾼다(DESIGN 6절). 아래 함수들은 모두 한 트랜잭션에서 차례로 부른다.
 * `TRUNCATE`는 커밋까지 읽기도 막아 자동완성이 95초 멈췄고, `DELETE`는 막지 않지만 죽은 행으로 표가 1.7배가 되고 3.5배 오래 걸린다(NOTES 2026-12-30).
 */
const NEXT = "_next";
const SWAPPED = ["tag", "tag_keyword"] as const;

/** 색인 없는 빈 새 표를 만든다. 동시에 도는 다른 가져오기는 이 트랜잭션이 끝날 때까지 기다린다(열쇠는 이 스키마의 tag_import) */
export async function createNextTags(tx: Db): Promise<void> {
  await sql`select pg_advisory_xact_lock('tag_import'::regclass::oid::bigint)`.execute(tx);
  for (const t of SWAPPED) await sql`create table ${sql.id(t + NEXT)} (like ${sql.id(t)} including all excluding indexes)`.execute(tx);
}

/** 다 넣은 새 표에 지금 표와 같은 기본 키·유일 제약·색인·FK를 만들고 통계를 낸다. 정의를 카탈로그에서 읽으므로 마이그레이션이 색인을 바꿔도 따라간다 */
export async function indexNextTags(tx: Db): Promise<void> {
  for (const t of SWAPPED) {
    const defs = await sql<{ name: string; constraint: string | null; index: string }>`
      select i.relname as name, pg_get_constraintdef(c.oid) as constraint, pg_get_indexdef(i.oid) as index
      from pg_index x join pg_class i on i.oid = x.indexrelid
      left join pg_constraint c on c.conindid = i.oid and c.conrelid = x.indrelid and c.contype in ('p', 'u')
      where x.indrelid = ${t}::regclass order by i.relname`.execute(tx);
    for (const d of defs.rows) {
      const [table, name] = [sql.id(t + NEXT), sql.id(d.name + NEXT)];
      if (d.constraint !== null) await sql`alter table ${table} add constraint ${name} ${sql.raw(d.constraint)}`.execute(tx);
      else {
        // "CREATE [UNIQUE] INDEX 이름 ON 표 USING …"에서 이름과 표만 바꾼다
        const unique = d.index.startsWith("CREATE UNIQUE ") ? sql`unique` : sql``;
        await sql`create ${unique} index ${name} on ${table} ${sql.raw(d.index.slice(d.index.indexOf(" USING ")))}`.execute(tx);
      }
    }
  }
  await sql`alter table tag_keyword_next add constraint tag_keyword_tag_id_fkey foreign key (tag_id) references tag_next (id) on delete cascade`.execute(tx);
  for (const t of SWAPPED) await sql`analyze ${sql.id(t + NEXT)}`.execute(tx);
}

/** 교체용 잠금을 한 번에 기다리는 시간. 기다리는 동안 새 자동완성 요청이 그 뒤에 줄을 서므로 짧게 둔다 */
const SWAP_LOCK_MS = 500;
const SWAP_RETRY_MS = 1000;
/** 백업(pg_dump)처럼 표를 오래 읽는 연결이 끝나기를 기다리는 횟수. 넘으면 가져오기가 실패하고 옛 데이터가 남는다 */
const SWAP_TRIES = 200;

/** 옛 표를 버리고 새 표를 그 이름으로 바꾼다. 여기서 커밋까지만 읽기가 기다린다. 트랜잭션의 마지막에 부른다 */
export async function swapNextTags(tx: Db): Promise<void> {
  for (let i = 1; ; i++) {
    await sql`savepoint swap_tags`.execute(tx);
    try {
      await sql`set local lock_timeout = ${sql.lit(SWAP_LOCK_MS)}`.execute(tx);
      await sql`lock table tag_alias, tag_keyword, tag in access exclusive mode`.execute(tx); // 자동완성 질의가 잠그는 순서(tag_keyword, tag)와 같게
      break;
    } catch (e) {
      if ((e as { code?: string }).code !== "55P03" || i >= SWAP_TRIES) throw e;
      await sql`rollback to savepoint swap_tags`.execute(tx); // lock_timeout도 되돌린다
      await new Promise((ok) => setTimeout(ok, SWAP_RETRY_MS));
    }
  }
  await sql`set local lock_timeout to default`.execute(tx);
  // tag_alias는 비어 있는 표라(DESIGN 6절) 갈지 않고 비운 뒤 FK만 새 tag로 옮긴다
  await sql`truncate tag_alias`.execute(tx);
  await sql`alter table tag_alias drop constraint tag_alias_tag_id_fkey`.execute(tx);
  await sql`drop table tag_keyword, tag`.execute(tx);
  // 표, 색인(제약 이름도 같이 바뀐다), id 시퀀스
  const r = await sql<{ relname: string; relkind: string }>`
    select relname, relkind from pg_class where relnamespace = (select relnamespace from pg_class where oid = 'tag_next'::regclass)
    and (oid in ('tag_next'::regclass, 'tag_keyword_next'::regclass)
         or oid in (select indexrelid from pg_index where indrelid in ('tag_next'::regclass, 'tag_keyword_next'::regclass)))`.execute(tx);
  await sql`alter sequence tag_next_id_seq rename to tag_id_seq`.execute(tx);
  for (const { relname, relkind } of r.rows) {
    await sql`alter ${relkind === "i" ? sql`index` : sql`table`} ${sql.id(relname)} rename to ${sql.id(relname.slice(0, -NEXT.length))}`.execute(tx);
  }
  await sql`alter table tag_alias add constraint tag_alias_tag_id_fkey foreign key (tag_id) references tag (id) on delete cascade`.execute(tx);
}

/** 한 묶음을 새 표에 넣고 이름 → id */
export async function insertNextTags(tx: Db, rows: readonly TagInsert[]): Promise<Map<string, number>> {
  const col = <T>(f: (r: TagInsert) => T) => rows.map(f);
  const r = await sql<{ id: number; name: string }>`
    insert into tag_next (name, category, post_count, description, body, keywords, other_names, major_category, minor_category, name_key, ko_text, body_en)
    select name, category, post_count, description, body, string_to_array(keywords, ${US}), string_to_array(other_names, ${US}),
           major_category, minor_category, name_key, ko_text, body_en
    from unnest(${col((x) => x.name)}::text[], ${col((x) => x.category)}::smallint[], ${col((x) => x.postCount)}::int[],
                ${col((x) => x.description)}::text[], ${col((x) => x.body)}::text[], ${col((x) => x.keywords.join(US))}::text[],
                ${col((x) => x.otherNames.join(US))}::text[], ${col((x) => x.majorCategory)}::text[], ${col((x) => x.minorCategory)}::text[],
                ${col((x) => x.nameKey)}::text[], ${col((x) => x.koText)}::text[], ${col((x) => x.bodyEn)}::text[])
         as t(name, category, post_count, description, body, keywords, other_names, major_category, minor_category, name_key, ko_text, body_en)
    returning id, name`.execute(tx);
  return new Map(r.rows.map((x) => [x.name, x.id]));
}

/** postCount는 그 태그의 post_count(한국어 자동완성이 키워드 색인만 읽고 고르게, 마이그레이션 0006) */
export async function insertNextKeywords(tx: Db, rows: ReadonlyArray<{ tagId: number; key: string; kind: number; postCount: number }>): Promise<void> {
  if (rows.length === 0) return;
  await sql`
    insert into tag_keyword_next (tag_id, key, kind, post_count)
    select * from unnest(${rows.map((x) => x.tagId)}::int[], ${rows.map((x) => x.key)}::text[], ${rows.map((x) => x.kind)}::smallint[],
                         ${rows.map((x) => x.postCount)}::int[])`.execute(tx);
}

export async function insertImport(db: Db, x: { fileName: string; sha256: string; enSha256: string | null; size: number; rows: number; columns: string[]; stats: Record<string, number> }) {
  return db
    .insertInto("tag_import")
    .values({ file_name: x.fileName, file_sha256: x.sha256, en_sha256: x.enSha256, file_size: x.size, row_count: x.rows, columns: x.columns, stats: JSON.stringify(x.stats) })
    .returning(["id", "imported_at"])
    .executeTakeFirstOrThrow();
}

/** 가져오기 커밋 뒤. tag_keyword를 vacuum해서 한국어 자동완성이 색인만 읽게 한다(가시성 맵이 없으면 행마다 표를 다시 읽는다). 통계는 indexNextTags가 냈다 */
export async function vacuumTags(db: Db): Promise<void> {
  await sql`vacuum tag_keyword`.execute(db);
}

export interface SuggestRow {
  name: string;
  category: number;
  post_count: number;
  body: string;
  body_en: string;
  keywords: string[];
}

/** 같은 뜻이면 영어가 한국어보다 두 배쯤 길어서 두 배까지 보낸다 */
const COLS = sql`t.name, t.category, t.post_count, left(t.body, ${200}) as body, left(t.body_en, ${400}) as body_en, t.keywords`;

/**
 * 영문 접두 일치를 post_count 순으로. fenced면 먼저 접두 색인으로 후보를 다 고른 뒤 정렬한다(`offset 0`이 하위 질의를 펼치지 못하게 막는다).
 * 실측(NOTES Phase 5): 짧은 접두는 후보가 많아 post_count 색인을 따라가는 편이 빠르고(0.1ms, 울타리면 11~15ms),
 * 긴 접두는 계획기가 후보 수를 많게 잡아 post_count 색인을 끝까지 훑는다(`hatsunem` 18ms, 울타리면 0.4ms).
 */
export async function englishPrefix(db: Db, prefix: string, limit: number, fenced: boolean): Promise<SuggestRow[]> {
  const from = fenced ? sql`(select * from tag where name_key like ${prefix} offset 0) t` : sql`tag t where t.name_key like ${prefix}`;
  return (await sql<SuggestRow>`select ${COLS} from ${from} order by t.post_count desc, t.id limit ${limit}`.execute(db)).rows;
}

/** 영문 부분 일치(접두 일치 제외). 늘 울타리를 친다: 울타리가 없으면 계획기가 post_count 색인을 끝까지 훑을 수 있다(30ms, 울타리면 3글자 최악 11ms) */
export async function englishContains(db: Db, contains: string, prefix: string, limit: number): Promise<SuggestRow[]> {
  const r = await sql<SuggestRow>`
    select ${COLS} from (select * from tag where name_key like ${contains} offset 0) t
    where t.name_key not like ${prefix} order by t.post_count desc, t.id limit ${limit}`.execute(db);
  return r.rows;
}

/**
 * 한국어: 키워드 전체가 같음(0) → 키워드 접두(1) → 키워드 낱말 접두(2) → 키워드·본문 부분 일치(3, contains가 null이면 안 함).
 * key는 공백을 뺀 검색어, prefix는 key의 접두 패턴. 순서와 결과는 suggestKoreanReference와 같다.
 *
 * 단계마다 따로 post_count 순으로 2×limit개만 고른 뒤 합쳐, 태그마다 가장 앞 단계를 매겨 정렬한다(한 문장).
 * 2×limit이면 충분하다: 어떤 단계까지 모은 태그가 limit개 이상이면 그 뒤 단계는 결과에 들지 못하고, 모자라면 앞 단계들이 빠짐없이 모인 것이라
 * (앞 단계 태그는 모두 합쳐 limit개 미만) 이 단계의 2×limit개에서 앞 단계 태그를 빼도 limit개 이상(또는 이 단계 전부)이 남는다.
 * - 키워드 단계(0~2)는 tag_keyword 색인(key, kind, post_count, tag_id)만 읽는다. 전체 같음은 색인 순서대로 limit에서 멈추고, 접두는 범위 안에서 정렬한다.
 * - 부분 일치(3)는 키워드 단계가 limit개를 못 채웠을 때만 돈다(한 번만 도는 조건이라 아니면 스캔하지 않는다). 늘 울타리를 친다:
 *   없으면 계획기가 드문 검색어에서 post_count 색인을 끝까지 훑는다(`타마키` 94ms). 울타리는 일치가 많으면 느리지만(`캐릭터` 71ms)
 *   그런 검색어는 키워드 단계에서 이미 찬다.
 * 처음 구현(suggestKoreanReference)은 모두 모아 정렬해서, 새 CSV(mengod-hf)처럼 캐릭터 5만 개 본문이 같은 틀("…캐릭터를 나타내는 태그")이고
 * 묶음 키워드 `캐릭터`도 5만 개면 `캐릭터` 266~326ms가 됐다. 질의 127개에서 결과가 같고 최악 18ms(NOTES 2026-11-08).
 */
export async function suggestKorean(db: Db, key: string, prefix: string, contains: string | null, limit: number): Promise<SuggestRow[]> {
  const kwStage = (where: ReturnType<typeof sql>, tier: number) =>
    sql`(select k.tag_id as id, ${tier}::int as tier from tag_keyword k where ${where} order by k.post_count desc, k.tag_id limit ${2 * limit})`;
  const keywordStages = sql`${kwStage(sql`k.kind = 0 and k.key = ${key}`, 0)} union all ${kwStage(sql`k.kind = 0 and k.key like ${prefix}`, 1)}
    union all ${kwStage(sql`k.kind = 1 and k.key like ${prefix}`, 2)}`;
  const containsStage =
    contains === null
      ? sql``
      : sql` union all (select t.id, 3 as tier from (select * from tag where ko_text like ${contains} offset 0) t
             where (select count(distinct id) from s) < ${limit} order by t.post_count desc, t.id limit ${2 * limit})`;
  const r = await sql<SuggestRow>`
    with s as (${keywordStages}),
         m as (select id, min(tier) as tier from (select * from s${containsStage}) u group by id)
    select ${COLS} from m join tag t on t.id = m.id order by m.tier, t.post_count desc, t.id limit ${limit}`.execute(db);
  return r.rows;
}

/** 한국어 검색의 처음 구현(한 질의로 모두 모아 정렬). suggestKorean과 결과가 같은지 대조하는 기준으로 남긴다(tags.test.ts) */
export async function suggestKoreanReference(db: Db, key: string, prefix: string, contains: string | null, limit: number): Promise<SuggestRow[]> {
  const kw = sql`select k.tag_id, min(case when k.kind = 0 and k.key = ${key} then 0 when k.kind = 0 then 1 else 2 end) as tier
                 from tag_keyword k where k.key like ${prefix} group by k.tag_id`;
  const all = contains === null ? kw : sql`${kw} union all select t.id, 3 from tag t where t.ko_text like ${contains}`;
  const r = await sql<SuggestRow>`
    with m as (select tag_id, min(tier) as tier from (${all}) u group by tag_id)
    select ${COLS} from m join tag t on t.id = m.tag_id order by m.tier, t.post_count desc, t.id limit ${limit}`.execute(db);
  return r.rows;
}

export async function lookupNames(db: Db, names: readonly string[]) {
  if (names.length === 0) return [];
  const r = await sql<SuggestRow>`select ${COLS} from tag t where t.name = any(${[...names]}::text[])`.execute(db);
  return r.rows;
}
