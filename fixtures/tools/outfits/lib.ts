// "랜덤 여자의상"·"랜덤 남자의상" 와일드카드 일회용 작업의 공통 부분 (NOTES 2026-11-21, 11-22).
// 테마별 의상 줄(<작업 폴더>/themes/*.txt, git 무시)을 태그 CSV와 대조하고 시드 JSON으로 조립한다.
// 작업 폴더: 여자의상 data/outfits-work(기본값), 남자의상 data/outfits-men-work(OUTFITS_WORK로 지정).
// 기본 와일드카드 작업(fixtures/tools/defaults2/)과 같은 방식: 스크립트만 저장소에, 내용과 산출물은 data/에.
import { existsSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { descriptionGroup, readTagCsv, type TagRecord } from "../../../apps/api/src/services/tagcsv.ts";
import { cleanup, isComment, parse, promptTag, type Node } from "../../../packages/core/src/index.ts";

export const CSV = process.env.WAKAAKA_TAGS_CSV ?? "data/danbooru-tags-kr-2026-11-10.csv";
export const WORK = process.env.OUTFITS_WORK ?? "data/outfits-work";
/** 기본 와일드카드(11-04 CSV로 묶은 것). 의상·장신구·무늬 묶음을 "의상 목록"으로 쓴다 */
export const DEFAULTS = "data/defaults-work/defaults.json";

/** 이 아래는 모델이 잘 모른다고 보고 오류 */
export const MIN_POSTS = 200;
/** 이 아래는 경고 */
export const WARN_POSTS = 1000;
/** 한 줄의 선택지 조합 수 상한 */
export const MAX_COMBOS = 3000;

export interface Tag extends TagRecord {
  prompt: string;
  /** `[대분류 > 소분류]` 또는 한 단계 표시, 없으면 "" */
  bracket: string;
  /** 기본 와일드카드의 의상·장신구·무늬 묶음 이름(없으면 null) */
  bucket: string | null;
}

/** 의상 목록에서 빼는 묶음: 특정 작품·캐릭터 옷, 벗은 상태, 망가진 옷 */
const BUCKET_SKIP = /작품별|> 코스프레$|벗은 옷|미착용|파손·젖음|후광|피어싱|배색/;

/** 의상 묶음 밖이지만 옷의 모양을 말하는 태그라 허용하는 것 */
export const EXTRA_OK = new Set([
  "bare shoulders", "midriff", "zettai ryouiki", "off shoulder", "bare legs", "bare arms", "barefoot", "collarbone",
  "sleeves past wrists", "sleeves past fingers", "skirt set", "shirt tucked in", "midriff peek",
]);

export function loadTags(): { tags: Tag[]; byPrompt: Map<string, Tag> } {
  const csv = readTagCsv(readFileSync(CSV, "utf8"));
  const bucketOf = new Map<string, string>();
  const d = JSON.parse(readFileSync(DEFAULTS, "utf8")) as { wildcards: Array<{ name: string; doc: { items: Array<{ text?: string }> } }> };
  for (const w of d.wildcards) {
    if (!/^(의상|장신구|색·무늬) >/.test(w.name) || BUCKET_SKIP.test(w.name)) continue;
    for (const it of w.doc.items) if (it.text !== undefined) bucketOf.set(it.text.replace(/^\\#/, "#"), w.name);
  }
  const tags = csv.records.map((r): Tag => {
    const g = descriptionGroup(r.description);
    const single = g ? null : (/^\[\s*([^\]]+?)\s*\]/.exec(r.description)?.[1] ?? null);
    const prompt = promptTag(r.name);
    return { ...r, prompt, bracket: g ? `${g.major} > ${g.minor}` : (single ?? ""), bucket: bucketOf.get(prompt) ?? null };
  });
  const byPrompt = new Map<string, Tag>();
  // 같은 프롬프트 표기가 둘이면 post_count가 큰 쪽(일반 태그 우선)
  for (const t of tags) {
    const cur = byPrompt.get(t.prompt);
    if (!cur || (t.category === 0 && cur.category !== 0) || (t.category === cur.category && t.postCount > cur.postCount)) byPrompt.set(t.prompt, t);
  }
  return { tags, byPrompt };
}

export const byPopularity = (a: Tag, b: Tag) => b.postCount - a.postCount || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

// ---------------------------------------------------------------- 테마 파일

export interface Line {
  /** 파일의 줄 번호(1부터) */
  no: number;
  text: string;
  comment: boolean;
}

/** 한 줄 = 항목 하나. 빈 줄은 버린다. `#`로 시작하면 주석 항목(소제목) */
export function readTheme(path: string): Line[] {
  const raw = readFileSync(path, "utf8").replace(/^﻿/, "");
  const out: Line[] = [];
  raw.split(/\r?\n/).forEach((l, i) => {
    const text = l.trim();
    if (text !== "") out.push({ no: i + 1, text, comment: isComment(text) });
  });
  return out;
}

/** 노드 목록이 낼 수 있는 모든 문자열. cap을 넘으면 null */
export function expansions(nodes: readonly Node[], cap: number): string[] | null {
  let acc = [""];
  for (const n of nodes) {
    let parts: string[];
    if (n.type === "text") parts = [n.value];
    else if (n.type === "choice") {
      parts = [];
      for (const alt of n.alts) {
        const e = expansions(alt, cap);
        if (e === null) return null;
        parts.push(...e);
      }
    } else throw new Error("references are not allowed in outfit lines");
    if (acc.length * parts.length > cap) return null;
    acc = acc.flatMap((a) => parts.map((p) => a + p));
  }
  return acc;
}

export interface Issue {
  no: number;
  level: "error" | "warn";
  msg: string;
}

export interface Checked {
  issues: Issue[];
  /** 주석이 아닌 줄마다의 모든 조합(쉼표 정리 뒤) */
  combos: Map<number, string[]>;
  usedTags: Map<string, number>;
}

/** 텍스트 맨 끝이 ` hair`·` eyes`처럼 옷이 아닌 것 */
const NOT_CLOTHES = /(^| )(hair|eyes|breasts|girl|girls|boy|boys|background|smile|pose)$|^(solo|looking at viewer|standing|sitting)$/;

/** 테마 파일이 든 작업 폴더의 index.json에서 "피할 태그" 정규식을 읽는다(없으면 null). 남자의상에서 여자 옷 태그를 경고하는 데 쓴다 */
export function avoidOf(themeFile: string): RegExp | null {
  const index = `${dirname(dirname(themeFile))}/index.json`;
  if (!existsSync(index)) return null;
  const avoid = (JSON.parse(readFileSync(index, "utf8")) as { avoid?: string }).avoid;
  return avoid ? new RegExp(avoid) : null;
}

export function checkLines(lines: Line[], byPrompt: Map<string, Tag>, avoid: RegExp | null = null): Checked {
  const issues: Issue[] = [];
  const combos = new Map<number, string[]>();
  const usedTags = new Map<string, number>();
  const seenText = new Map<string, number>();
  const reported = new Set<string>();
  const once = (no: number, level: Issue["level"], key: string, msg: string) => {
    if (reported.has(key)) return;
    reported.add(key);
    issues.push({ no, level, msg });
  };
  for (const l of lines) {
    if (l.comment) continue;
    if (/^\d+\*/.test(l.text)) issues.push({ no: l.no, level: "error", msg: "줄 맨 앞의 `숫자*` 가중치는 쓰지 않는다(선택지 안의 `{3*a|b}`만 가능)" });
    const dup = seenText.get(l.text);
    if (dup !== undefined) issues.push({ no: l.no, level: "error", msg: `${dup}번 줄과 똑같은 줄` });
    seenText.set(l.text, l.no);
    const p = parse(l.text, "stored");
    if (!p.ok) {
      issues.push({ no: l.no, level: "error", msg: `문법 오류 ${p.error.code} (위치 ${p.error.start}~${p.error.end}): ${l.text.slice(Math.max(0, p.error.start - 10), p.error.end + 10)}` });
      continue;
    }
    if (/\$\{/.test(l.text)) {
      issues.push({ no: l.no, level: "error", msg: "참조 `${…}`는 쓰지 않는다" });
      continue;
    }
    const ex = expansions(p.nodes, MAX_COMBOS);
    if (ex === null) {
      issues.push({ no: l.no, level: "error", msg: `선택지 조합이 ${MAX_COMBOS}개를 넘는다. 선택지를 줄인다` });
      continue;
    }
    const cleaned = [...new Set(ex.map((e) => cleanup(e)))];
    combos.set(l.no, cleaned);
    let minTags = Infinity;
    let maxTags = 0;
    for (const c of cleaned) {
      const parts = c.split(",").map((s) => s.trim());
      minTags = Math.min(minTags, parts.length);
      maxTags = Math.max(maxTags, parts.length);
      const inLine = new Set<string>();
      for (const t of parts) {
        if (inLine.has(t)) once(l.no, "error", `dup:${l.no}:${t}`, `한 조합 안에 같은 태그가 두 번: ${t}`);
        inLine.add(t);
        usedTags.set(t, (usedTags.get(t) ?? 0) + 1);
        const tag = byPrompt.get(t);
        if (!tag) {
          once(l.no, "error", `unk:${l.no}:${t}`, `없는 태그: "${t}"${suggest(t, byPrompt)}`);
          continue;
        }
        if (tag.category !== 0) once(l.no, "error", `cat:${t}`, `일반 태그가 아님(분류 ${tag.category}): ${t}`);
        else if (NOT_CLOTHES.test(t)) once(l.no, "error", `nc:${t}`, `옷이 아닌 태그: ${t}`);
        else if (tag.postCount < MIN_POSTS) once(l.no, "error", `low:${t}`, `게시물 ${tag.postCount}개뿐인 태그(최소 ${MIN_POSTS}): ${t}`);
        else if (tag.postCount < WARN_POSTS) once(l.no, "warn", `lowW:${t}`, `게시물 ${tag.postCount}개(권장 ${WARN_POSTS} 이상): ${t}`);
        if (avoid?.test(t)) once(l.no, "warn", `avoid:${t}`, `이 작업에서 피하는 태그(index.json의 avoid): ${t}`);
        if (tag.category === 0 && tag.bucket === null && !EXTRA_OK.has(t)) once(l.no, "warn", `out:${t}`, `의상 목록 밖 태그: ${t}  [${tag.bracket}] ${tag.body.slice(0, 40)}`);
      }
    }
    if (minTags < 3) issues.push({ no: l.no, level: "warn", msg: `태그가 ${minTags}개뿐인 조합이 있다(구체적으로: 4~9개 권장)` });
    if (maxTags > 12) issues.push({ no: l.no, level: "warn", msg: `태그가 ${maxTags}개인 조합이 있다(12개 이하 권장)` });
  }
  return { issues, combos, usedTags };
}

/** 없는 태그의 대안: 마지막 단어(옷 이름)가 든 태그 중 인기 순 */
function suggest(t: string, byPrompt: Map<string, Tag>): string {
  const words = t.split(" ").filter((w) => w.length > 1);
  if (words.length === 0) return "";
  const last = words[words.length - 1]!;
  const hits: Tag[] = [];
  for (const tag of byPrompt.values()) if (tag.category === 0 && tag.postCount >= WARN_POSTS && tag.prompt.split(" ").includes(last)) hits.push(tag);
  hits.sort(byPopularity);
  const all = words.length > 1 ? hits.filter((h) => words.every((w) => h.prompt.includes(w))) : [];
  const pick = [...all, ...hits.filter((h) => !all.includes(h))].slice(0, 8);
  return pick.length ? `  → 비슷한 태그: ${pick.map((h) => `${h.prompt}(${h.postCount})`).join(", ")}` : `  → "${last}"가 든 태그 없음. tags.ts로 찾는다`;
}

/** 재현되는 간단한 난수(견본 출력용) */
export function lcg(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}
