// 태그 CSV 읽기 (DESIGN 6절 "태그 가져오기"). DB와 무관한 순수 함수라 단위 테스트로 본다.
// 두 형식을 읽는다.
// - 헤더 있는 형식: 열 이름으로 읽는다. 옛 danbooru-tags.csv는 헤더가 4열인데 뒤쪽 행이 이름 없는 다섯째 열(위키 other_names)을 가진다(NOTES Phase 5).
// - 헤더 없는 형식(mengod-hf/danbooru-tags-kr): name,category,post_count,description 4열 고정. 이름의 밑줄이 공백으로 적혀 있다(NOTES 2026-11-08).
//   키워드 표기는 `키워드: …`(11-04까지)와 `<키워드> ….`(11-10부터) 둘 다 읽는다(NOTES 2026-11-19).

import { isSafeString } from "@wakaaka/core";

export const REQUIRED_COLUMNS = ["name", "category", "post_count"] as const;
export const OPTIONAL_COLUMNS = ["description", "major_category", "minor_category", "keywords", "other_names"] as const;
type Column = (typeof REQUIRED_COLUMNS)[number] | (typeof OPTIONAL_COLUMNS)[number];

/** Danbooru 기본 타입 번호(DATA_SCHEMA): general 0, artist 1, copyright 3, character 4, meta 5 */
export const TAG_CATEGORIES = [0, 1, 3, 4, 5] as const;
const NAME_MAX = 256;
const TEXT_MAX = 20_000;

export class TagCsvError extends Error {
  readonly line: number;
  constructor(line: number, message: string) {
    super(`line ${line}: ${message}`);
    this.line = line;
  }
}

export interface TagRecord {
  name: string;
  category: number;
  postCount: number;
  /** CSV 원문 그대로 */
  description: string;
  /** 설명에서 맨 앞 `[대분류 > 소분류]`와 끝의 키워드(`키워드: …`, 헤더 없는 형식은 `<키워드> …`도)를 뗀 본문 */
  body: string;
  keywords: string[];
  otherNames: string[];
  majorCategory: string | null;
  minorCategory: string | null;
}

export interface TagCsv {
  /** 헤더에 적힌 열 이름 그대로. 헤더 없는 형식이면 고정 4열 이름 */
  header: string[];
  /** 첫 행에 name 열이 없어 헤더 없는 형식으로 읽었는지 */
  headerless: boolean;
  /** 쓰지 않은(모르는) 열 이름 */
  unknownColumns: string[];
  /** 헤더에 other_names가 없고 한 칸 더 있어서 그 칸을 other_names로 읽은 행 수 */
  extraColumnRows: number;
  records: TagRecord[];
}

/** RFC 4180 CSV. 줄 끝은 CRLF와 LF 모두, 맨 앞 BOM은 뗀다. 필드 안 줄바꿈은 따옴표 안에서만 */
export function* parseCsv(text: string): Generator<{ line: number; fields: string[] }> {
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  let line = 1;
  const n = text.length;
  while (i < n) {
    const start = line;
    const fields: string[] = [];
    for (;;) {
      let f = "";
      if (text[i] === '"') {
        i++;
        for (;;) {
          if (i >= n) throw new TagCsvError(start, "unterminated quoted field");
          const c = text[i]!;
          if (c === '"') {
            if (text[i + 1] === '"') {
              f += '"';
              i += 2;
              continue;
            }
            i++;
            break;
          }
          if (c === "\n") line++;
          f += c;
          i++;
        }
        if (i < n && text[i] !== "," && text[i] !== "\n" && !(text[i] === "\r" && text[i + 1] === "\n")) throw new TagCsvError(line, "text after closing quote");
      } else {
        while (i < n && text[i] !== "," && text[i] !== "\n" && !(text[i] === "\r" && text[i + 1] === "\n")) {
          if (text[i] === '"') throw new TagCsvError(line, "quote inside an unquoted field");
          f += text[i];
          i++;
        }
      }
      fields.push(f);
      if (i >= n) break;
      if (text[i] === ",") {
        i++;
        continue;
      }
      i += text[i] === "\r" ? 2 : 1;
      line++;
      break;
    }
    yield { line: start, fields };
  }
}

const DESC = /^\[([^\]>]+?) > ([^\]]+)\]\s*/;
const KEYWORDS = "키워드:";

/** 설명 맨 앞의 `[대분류 > 소분류]`(예전 체계). 없으면 null. 기본 와일드카드 생성기가 묶는 데 쓴다(DESIGN 10절) */
export function descriptionGroup(description: string): { major: string; minor: string } | null {
  const m = DESC.exec(description);
  return m ? { major: m[1]!.trim(), minor: m[2]!.trim() } : null;
}

/** 설명 → 본문과 키워드. `[대분류 > 소분류]`는 예전 체계라 분류 열로 쓰지 않고 본문에서 떼기만 한다(DESIGN 6절) */
export function splitDescription(description: string): { body: string; keywords: string[] } {
  let body = description;
  const m = DESC.exec(body);
  if (m) body = body.slice(m[0].length);
  let keywords: string[] = [];
  const k = body.lastIndexOf(KEYWORDS);
  if (k >= 0) {
    keywords = splitList(body.slice(k + KEYWORDS.length), ",");
    body = body.slice(0, k);
  }
  return { body: body.trim(), keywords };
}

function splitList(s: string, sep: string): string[] {
  return [...new Set(s.split(sep).map((x) => x.trim()).filter((x) => x !== ""))];
}

/** 헤더 없는 형식의 고정 열 */
export const HEADERLESS_COLUMNS = ["name", "category", "post_count", "description"] as const;
const SINGLE = /^\[([^\]>]+)\]\s*/;
const GROUP_LABEL = /^<[^<>]*>$/;

const NEW_KEYWORDS = "<키워드>";

/**
 * 헤더 없는 형식(mengod-hf)의 설명 → 본문과 키워드. splitDescription에 더해 한 단계 표시 `[작가]`를 본문에서 떼고,
 * 키워드의 묶음 표시 `<교복>`은 꺾쇠만 떼어 키워드로 둔다(school_uniform의 `<교복>`처럼 그 태그의 이름인 경우가 많다. DESIGN 6절).
 * 키워드 표기 둘을 모두 읽는다: `… 키워드: <묶음>, a, b`(11-04까지)와 `… <키워드> 묶음, a, b.`(11-10부터). 두 표시가 다 있으면 뒤의 것.
 * 새 표기의 끝 마침표 규칙은 dropFinalPeriod. name은 태그 이름(밑줄 표기)이고 그 규칙에만 쓴다.
 * 헤더 있는 형식은 이 규칙을 쓰지 않는다(옛 CSV를 읽은 결과가 바뀌지 않게).
 * 노드 저장소 `wakaaka_node/tagcsv.py`의 split_description과 같은 규칙이다(DESIGN 8절 "노드의 태그 인덱스").
 */
export function splitHeaderlessDescription(description: string, name?: string): { body: string; keywords: string[] } {
  let body = description;
  const m = DESC.exec(body);
  if (m) body = body.slice(m[0].length);
  let keywords: string[] = [];
  const kOld = body.lastIndexOf(KEYWORDS);
  const kNew = body.lastIndexOf(NEW_KEYWORDS);
  if (kOld >= 0 && kOld > kNew) {
    keywords = splitList(body.slice(kOld + KEYWORDS.length), ",");
    body = body.slice(0, kOld);
  } else if (kNew >= 0) {
    keywords = dropFinalPeriod(splitList(body.slice(kNew + NEW_KEYWORDS.length), ","), name);
    body = body.slice(0, kNew);
  }
  body = body.trim();
  if (!m) {
    const s = SINGLE.exec(body);
    if (s) body = body.slice(s[0].length).trim();
  }
  keywords = keywords.map((k) => (GROUP_LABEL.test(k) ? k.slice(1, -1).trim() : k)).filter((k) => k !== "");
  return { body, keywords: [...new Set(keywords)] };
}

/**
 * 새 표기는 끝에 마침표를 붙이되, 마지막 키워드가 이미 `.`로 끝나면 덧붙이지 않는다(`loading..`, `studio C.H.`).
 * 그래서 마지막 키워드의 끝 마침표 하나를 떼되, `..`로 끝나거나 이름 키가 태그 이름과 같으면(`c.c.`의 `C.C.`) 둔다.
 * 어느 쪽도 아니면 원래 마침표여도 뗀다(`studio C.H.` → `studio C.H`). 뗀 뒤 비거나 앞 키워드와 겹치면 뺀다.
 * 11-04와 11-10을 대조해 고른 규칙이다(NOTES 2026-11-19).
 */
function dropFinalPeriod(keywords: string[], name: string | undefined): string[] {
  const last = keywords.at(-1);
  if (last === undefined || !last.endsWith(".") || last.endsWith("..")) return keywords;
  if (name !== undefined && nameKey(last) === nameKey(name)) return keywords;
  const head = keywords.slice(0, -1);
  const cut = last.slice(0, -1).trim();
  return cut === "" || head.includes(cut) ? head : [...head, cut];
}

export function readTagCsv(text: string): TagCsv {
  const rows = parseCsv(text);
  const first = rows.next();
  if (first.done) throw new TagCsvError(1, "empty file");
  const headerless = !first.value.fields.some((h) => h.trim() === "name");
  if (headerless) return readHeaderless(first.value, rows);
  const header = first.value.fields.map((h) => h.trim());
  const index = new Map<Column, number>();
  const unknownColumns: string[] = [];
  header.forEach((h, j) => {
    if ((REQUIRED_COLUMNS as readonly string[]).includes(h) || (OPTIONAL_COLUMNS as readonly string[]).includes(h)) {
      if (index.has(h as Column)) throw new TagCsvError(1, `duplicate column ${h}`);
      index.set(h as Column, j);
    } else unknownColumns.push(h);
  });
  for (const c of REQUIRED_COLUMNS) if (!index.has(c)) throw new TagCsvError(1, `missing column ${c}`);
  // 헤더 없는 다섯째 열 → other_names (헤더에 other_names가 없을 때만)
  const extraIndex = index.has("other_names") ? null : header.length;

  const names = new Set<string>();
  const records: TagRecord[] = [];
  let extraColumnRows = 0;
  for (const { line, fields } of rows) {
    if (fields.length === 1 && fields[0] === "") continue; // 빈 줄
    let extra: string | null = null;
    if (fields.length === header.length + 1 && extraIndex !== null) {
      extra = fields[extraIndex]!;
      extraColumnRows++;
    } else if (fields.length !== header.length) throw new TagCsvError(line, `expected ${header.length} fields, got ${fields.length}`);
    checkFields(line, fields);
    const get = (c: Column) => (index.has(c) ? fields[index.get(c)!]! : "");

    const name = get("name");
    const { category, postCount } = checkRow(line, name, get("category"), get("post_count"), names);

    const description = get("description");
    const split = splitDescription(description);
    const keywords = index.has("keywords") ? splitList(get("keywords"), ",") : split.keywords;
    const other = index.has("other_names") ? get("other_names") : (extra ?? "");
    const major = get("major_category").trim();
    const minor = get("minor_category").trim();
    records.push({
      name,
      category,
      postCount,
      description,
      body: split.body,
      keywords,
      otherNames: splitList(other, "|"),
      majorCategory: major === "" ? null : major,
      minorCategory: minor === "" ? null : minor,
    });
  }
  return { header, headerless: false, unknownColumns, extraColumnRows, records };
}

function checkFields(line: number, fields: string[]) {
  for (const f of fields) {
    if (!isSafeString(f)) throw new TagCsvError(line, "field contains characters that are not allowed");
    if (f.length > TEXT_MAX) throw new TagCsvError(line, "field is too long");
  }
}

/** 이름·분류·포스트 수 검사와 이름 중복. 두 형식이 같이 쓴다 */
function checkRow(line: number, name: string, cat: string, pc: string, names: Set<string>): { category: number; postCount: number } {
  if (name === "" || name.length > NAME_MAX || /\s/.test(name)) throw new TagCsvError(line, `bad tag name ${JSON.stringify(name)}`);
  if (names.has(name)) throw new TagCsvError(line, `duplicate tag name ${name}`);
  names.add(name);
  const category = Number(cat);
  if (!/^[0-9]$/.test(cat) || !(TAG_CATEGORIES as readonly number[]).includes(category)) throw new TagCsvError(line, `bad category ${cat}`);
  if (!/^[0-9]{1,10}$/.test(pc) || Number(pc) > 2 ** 31 - 1) throw new TagCsvError(line, `bad post_count ${pc}`);
  return { category, postCount: Number(pc) };
}

/**
 * 헤더 없는 형식(mengod-hf). 4열 고정, 첫 행도 데이터. 이름의 공백은 밑줄로 되돌린다(Danbooru 이름에는 공백이 없다).
 * 앞뒤 공백이나 겹친 공백은 되돌리면 이상한 이름(`_a`, `a__b`)이 되므로 오류로 멈춘다.
 */
function readHeaderless(first: { line: number; fields: string[] }, rest: Iterable<{ line: number; fields: string[] }>): TagCsv {
  const names = new Set<string>();
  const records: TagRecord[] = [];
  for (const { line, fields } of [first, ...rest]) {
    if (fields.length === 1 && fields[0] === "") continue; // 빈 줄
    if (fields.length !== HEADERLESS_COLUMNS.length) throw new TagCsvError(line, `expected ${HEADERLESS_COLUMNS.length} fields, got ${fields.length} (no header row, so the fixed columns ${HEADERLESS_COLUMNS.join(",")} are used)`);
    checkFields(line, fields);
    const [raw, cat, pc, description] = fields as [string, string, string, string];
    if (raw !== raw.trim() || / {2}|_/.test(raw)) throw new TagCsvError(line, `bad tag name ${JSON.stringify(raw)} (no header row: names use spaces for underscores)`);
    const name = raw.replaceAll(" ", "_");
    const { category, postCount } = checkRow(line, name, cat, pc, names);
    const split = splitHeaderlessDescription(description, name);
    records.push({ name, category, postCount, description, body: split.body, keywords: split.keywords, otherNames: [], majorCategory: null, minorCategory: null });
  }
  return { header: [...HEADERLESS_COLUMNS], headerless: true, unknownColumns: [], extraColumnRows: 0, records };
}

/**
 * 영어 설명 CSV(DESIGN 6절 "영어 설명")를 태그 이름(밑줄 표기) → 영어 설명으로. 헤더가 있고 `tag`와 `definition_en` 열만 쓴다.
 * 빈 설명은 없는 것으로 친다.
 */
export function readEnglishCsv(text: string): Map<string, string> {
  const rows = parseCsv(text);
  const first = rows.next();
  if (first.done) throw new TagCsvError(1, "empty file");
  const header = first.value.fields.map((h) => h.trim());
  const [nameAt, bodyAt] = ["tag", "definition_en"].map((c) => {
    const i = header.indexOf(c);
    if (i < 0) throw new TagCsvError(1, `missing column ${c}`);
    return i;
  }) as [number, number];
  const names = new Set<string>();
  const out = new Map<string, string>();
  for (const { line, fields } of rows) {
    if (fields.length === 1 && fields[0] === "") continue; // 빈 줄
    if (fields.length !== header.length) throw new TagCsvError(line, `expected ${header.length} fields, got ${fields.length}`);
    checkFields(line, fields);
    const name = fields[nameAt]!;
    if (names.has(name)) throw new TagCsvError(line, `duplicate tag name ${name}`);
    names.add(name);
    const body = fields[bodyAt]!.trim();
    if (body !== "") out.set(name, body);
  }
  return out;
}

const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힣]/;
export const hasHangul = (s: string) => HANGUL.test(s);

/** 영문 검색 키: 밑줄·공백을 빼고 소문자 (DESIGN 7절 "태그 자동완성") */
export const nameKey = (s: string) => s.replace(/[_\s]/g, "").toLowerCase();
/** 한국어 검색 키: 공백을 빼고 소문자 */
export const koKey = (s: string) => s.replace(/\s/g, "").toLowerCase();

/** 한국어 검색에 쓰는 이름들: 키워드와 한글이 든 other_names */
export function koNames(r: TagRecord): string[] {
  return [...r.keywords, ...r.otherNames.filter(hasHangul).map((o) => o.replaceAll("_", " "))];
}

/**
 * 한국어 접두 검색 표(tag_keyword)의 행. kind 0: 이름 전체(공백 제거), kind 1: 공백으로 나눈 낱말.
 * 같은 태그 안에서 겹치는 키는 한 번만, kind 0이 이긴다.
 */
export function keywordRows(r: TagRecord): Array<{ key: string; kind: 0 | 1 }> {
  const out = new Map<string, 0 | 1>();
  const names = koNames(r);
  for (const k of names) {
    const key = koKey(k);
    if (key !== "") out.set(key, 0);
  }
  for (const k of names) {
    const words = k.trim().split(/\s+/);
    if (words.length < 2) continue;
    for (const w of words) {
      const key = w.toLowerCase();
      if (key !== "" && !out.has(key)) out.set(key, 1);
    }
  }
  return [...out].map(([key, kind]) => ({ key, kind }));
}

/** 한국어 부분 일치용 글: 한국어 이름들과 한글이 든 본문. 영어 위키 본문은 넣지 않는다(색인만 커짐) */
export function koText(r: TagRecord): string {
  const parts = koNames(r);
  if (hasHangul(r.body)) parts.push(r.body);
  return parts.join("\n").toLowerCase();
}
