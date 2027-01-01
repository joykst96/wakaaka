// 태그 가져오기가 도는 동안의 자동완성 (DESIGN 6절 "태그 가져오기"): 커밋 전에는 옛 결과를 기다리지 않고, 커밋 뒤에는 새 결과, 실패하면 옛 결과.

import { type Kysely, sql } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { DB } from "../src/db/types.ts";
import { importTags } from "../src/services/tags.ts";
import { Client, setupEnv, type TestEnv } from "./helpers.ts";

let env: TestEnv;
let anon: Client;
beforeEach(async () => {
  env = await setupEnv();
  anon = new Client(env);
  await load(OLD);
});
afterEach(async () => {
  await env.close();
});

const OLD = ['long_hair,0,5000,"[a > b] 어깨를 넘는 머리카락. 키워드: 긴머리, 장발"', 'long_sleeves,0,4000,"[a > b] 긴 소매. 키워드: 긴소매"', 'old_only,0,10,"[a > b] 옛것. 키워드: 옛태그"'];
// long_hair는 이름이 같고 수와 키워드가 다르다(이름 유일 제약, 옛 행과 새 행이 섞이지 않는지)
const NEW = ['long_hair,0,9000,"[a > b] 새 설명. 키워드: 긴머리, 롱헤어"', 'long_dress,0,3000,"[a > b] 긴 드레스. 키워드: 긴드레스"', 'new_only,0,20,"[a > b] 새것. 키워드: 새태그"'];

const load = (lines: string[]) =>
  importTags(env.db, { fileName: "tags.csv", bytes: new TextEncoder().encode(["name,category,post_count,description", ...lines].join("\n") + "\n") });

/** 검색 결과를 [이름, 수] 목록으로. 10초 안에 답이 없으면 막힌 것으로 본다 */
async function ask(q: string): Promise<[string, number][]> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(`suggest "${q}" is blocked`)), 10_000)));
  try {
    const r = await Promise.race([anon.get(`/api/tags/suggest?q=${encodeURIComponent(q)}`), late]);
    expect(r.status).toBe(200);
    return r.body.tags.map((t: { name: string; postCount: number }) => [t.name, t.postCount]);
  } finally {
    clearTimeout(timer);
  }
}

const expectOld = async () => {
  expect(await ask("long")).toEqual([["long_hair", 5000], ["long_sleeves", 4000]]);
  expect(await ask("긴")).toEqual([["long_hair", 5000], ["long_sleeves", 4000]]);
  expect(await ask("장발")).toEqual([["long_hair", 5000]]);
  expect(await ask("옛태그")).toEqual([["old_only", 10]]);
  expect(await ask("롱헤어")).toEqual([]);
  const r = await anon.post("/api/tags/lookup", { names: ["old_only", "new_only"] });
  expect(Object.keys(r.body.tags)).toEqual(["old_only"]);
};
const expectNew = async () => {
  expect(await ask("long")).toEqual([["long_hair", 9000], ["long_dress", 3000]]);
  expect(await ask("긴")).toEqual([["long_hair", 9000], ["long_dress", 3000]]);
  expect(await ask("롱헤어")).toEqual([["long_hair", 9000]]);
  expect(await ask("장발")).toEqual([]);
  expect(await ask("옛태그")).toEqual([]);
  const r = await anon.post("/api/tags/lookup", { names: ["old_only", "new_only"] });
  expect(Object.keys(r.body.tags)).toEqual(["new_only"]);
};

/** 누군가 table의 잠금을 기다릴 때까지 기다린다 */
async function waitForLock(table: string, db: Kysely<DB>): Promise<void> {
  for (let i = 0; i < 400; i++) {
    const r = await sql`select 1 from pg_locks where relation = ${table}::regclass and not granted`.execute(db);
    if (r.rows.length > 0) return;
    await new Promise((ok) => setTimeout(ok, 10));
  }
  throw new Error(`nobody waits for ${table}`);
}

/** tag로 시작하는 표·색인·시퀀스, 열, 제약의 정의(스키마 이름은 뺀다) */
async function structure(e: TestEnv = env): Promise<string[]> {
  const r = await sql<{ x: string }>`
    with r as (select oid, relname, relkind from pg_class where relnamespace = ${e.schema}::regnamespace and relname like 'tag%')
    select 'rel ' || relkind::text || ' ' || relname as x from r
    union all select 'index ' || pg_get_indexdef(oid) from r where relkind = 'i'
    union all select 'constraint ' || r.relname || ' ' || conname || ' ' || pg_get_constraintdef(c.oid) from r join pg_constraint c on c.conrelid = r.oid
    union all select 'column ' || r.relname || ' ' || attnum || ' ' || attname || ' ' || format_type(atttypid, atttypmod) || ' ' || attnotnull::text || ' ' || attidentity::text
                     || ' ' || coalesce(pg_get_expr(d.adbin, d.adrelid), '')
              from r join pg_attribute a on a.attrelid = r.oid left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
              where r.relkind = 'r' and attnum > 0 and not attisdropped
    order by 1`.execute(e.db);
  return r.rows.map((x) => x.x.replaceAll(e.schema + ".", ""));
}

describe("가져오는 동안의 자동완성", () => {
  it("커밋 전에는 옛 결과를 바로, 커밋 뒤에는 새 결과를 돌려준다", async () => {
    await expectOld();
    let importing!: ReturnType<typeof load>;
    // tag_import에 쓰지 못하게 잠그면 가져오기는 태그를 다 넣은 뒤 그 행에서 멈춘다
    await env.db.transaction().execute(async (tx) => {
      await sql`lock table tag_import in share mode`.execute(tx);
      importing = load(NEW);
      importing.catch(() => {}); // 아래 await에서 본다
      await waitForLock("tag_import", tx);
      await expectOld();
    });
    expect((await importing).skipped).toBe(false);
    await expectNew();
  });

  it("영어 설명 파일만 바뀌어도 커밋 전에는 옛 설명을 바로 돌려준다", async () => {
    const put = (en: string) => importTags(env.db, { fileName: "tags.csv", bytes: new TextEncoder().encode("name,category,post_count\ncat,0,1\n"), english: new TextEncoder().encode(`tag,definition_en\ncat,${en}\n`) });
    const bodyEn = async () => (await anon.post("/api/tags/lookup", { names: ["cat"] })).body.tags.cat.bodyEn;
    await put("Old.");
    let importing!: ReturnType<typeof put>;
    await env.db.transaction().execute(async (tx) => {
      await sql`lock table tag_import in share mode`.execute(tx);
      importing = put("New.");
      importing.catch(() => {}); // 아래 await에서 본다
      await waitForLock("tag_import", tx);
      expect(await bodyEn()).toBe("Old.");
    });
    expect((await importing).skipped).toBe(false);
    expect(await bodyEn()).toBe("New.");
  });

  it("다 넣은 뒤 실패하면 옛 결과가 남고, 다시 가져올 수 있다", async () => {
    await sql`alter table tag_import add constraint no_more check (id < 0) not valid`.execute(env.db);
    await expect(load(NEW)).rejects.toThrow(/no_more/);
    await expectOld();
    await sql`alter table tag_import drop constraint no_more`.execute(env.db);
    await load(NEW);
    await expectNew();
  });

  it("표를 바꾼 뒤 커밋에서 실패해도 옛 결과와 표 구조가 남는다", async () => {
    await sql`create function fail_commit() returns trigger language plpgsql as $$ begin raise exception 'fail at commit'; end $$`.execute(env.db);
    await sql`create constraint trigger fail_commit after insert on tag_import deferrable initially deferred for each row execute function fail_commit()`.execute(env.db);
    const before = await structure();
    await expect(load(NEW)).rejects.toThrow(/fail at commit/);
    await expectOld();
    expect(await structure()).toEqual(before);
  });

  it("다른 연결이 표를 오래 읽고 있으면(백업) 바꾸기를 미루고, 그동안에도 자동완성은 답한다", async () => {
    let importing!: ReturnType<typeof load>;
    await env.db.transaction().execute(async (tx) => {
      await sql`select count(*) from tag, tag_keyword`.execute(tx);
      importing = load(NEW);
      importing.catch(() => {});
      await waitForLock("tag_keyword", tx); // 바꾸려고 기다리기 시작했다
      await expectOld();
    });
    await importing;
    await expectNew();
  });

  it("동시에 두 번 가져와도 차례로 끝난다", async () => {
    await Promise.all([load(NEW), load([...NEW, "extra,0,1,"])]);
    expect(await env.db.selectFrom("tag_import").select("id").execute()).toHaveLength(3);
    const last = await env.db.selectFrom("tag_import").select("row_count").orderBy("id", "desc").limit(1).executeTakeFirstOrThrow();
    expect(await env.db.selectFrom("tag").select("id").execute()).toHaveLength(last.row_count);
  });

  it("가져온 뒤에도 표 구조가 마이그레이션이 만든 것과 같다", async () => {
    const fresh = await setupEnv();
    try {
      const want = await structure(fresh);
      expect(want.length).toBeGreaterThan(30);
      expect(await structure()).toEqual(want);
      await load(NEW);
      expect(await structure()).toEqual(want);
    } finally {
      await fresh.close();
    }
  });
});
