// 내보내기: NovelAI Prompt Randomizer 프롬프트 (DESIGN 11절 "NovelAI 내보내기").
// NAI는 ||a|b|| 에서 하나를 같은 확률로 뽑는 것만 있고 중첩·가중치·개수·이스케이프가 없다(NOTES 2026-12-28).
// 그래서 가중치는 보기를 되풀이하고, 중첩과 개수는 조합을 펼쳐 한 겹으로 만든다.

import { expand, type ExpandError } from "./expand.ts";
import { isCommentItem, parse, type Node } from "./parser.ts";
import { bounded, sampleWithoutReplacement, SplitMix64 } from "./random.ts";
import { expandDocSchema, type ExpandDoc } from "./schema.ts";

export type NaiWarningCode =
  /** 글자 | : NAI에 이스케이프가 없다. 구간 안에서는 그 태그를 빼고, 밖에서는 캐릭터 프롬프트를 나누는 글자로 남는다 */
  | "W_PIPE"
  /** 글자 { } [ ] : NAI가 강조·약화로 읽는다 */
  | "W_BRACKET"
  /** (tag:1.2), <lora:…> : NAI에 없는 ComfyUI 표기 */
  | "W_COMFY"
  /** 줄바꿈을 공백으로 바꿨다 */
  | "W_NEWLINE"
  /** 구분자의 | 를 쉼표로 바꿨다 */
  | "W_SEP"
  /** 전부 뽑는 와일드카드의 순서를 문서 순서로 고정했다 */
  | "W_ORDER"
  /** 개수 뽑기를 나란한 구간으로 바꿨다(같은 것이 두 번 나올 수 있다) */
  | "W_COUNT"
  /** 조합이 너무 많아 일부만 넣었다 */
  | "W_SAMPLED"
  /** 가중치 비율을 어림했다 */
  | "W_WEIGHT"
  /** 결과가 길다 */
  | "W_SIZE";

export interface NaiWarning {
  code: NaiWarningCode;
  /** 문제가 난 문서의 해시와 와일드카드 ID(루트는 rootWildcard, 없으면 null), 항목 ID(와일드카드 전체의 경고에는 없음) */
  hash: string;
  wildcard: string | null;
  item?: string;
}

export type NaiResult = { ok: true; text: string; warnings: NaiWarning[] } | { ok: false; error: ExpandError };

/** NAI의 토큰 한도(모델마다 다름)를 넘을 만한 길이의 어림값 */
export const NAI_SIZE_WARN = 2000;
/** 한 구간에 정확히 펼치는 조합 수 */
export const NAI_COMBO_LIMIT = 100;
/** 가중치를 되풀이로 정확히 나타내는 보기 수(보기 종류의 2배가 더 크면 그쪽). 넘으면 이 안에서 어림한다 */
const COPY_LIMIT = 100;
/** 어림한 확률이 이만큼까지 어긋나면 받아들인다(전체 변동 거리) */
const ROUGH_ERROR = 0.02;
const WORK_LIMIT = 3_000_000;
// 숫자를 \d*\.?\d+로 쓰면 긴 숫자에서 제곱으로 느려진다
const COMFY = /(?<!\\)\([^()]*:\s*(?:\d+(?:\.\d+)?|\.\d+)\s*\)|<(?:lora|lyco|hypernet):/i;

interface Where {
  hash: string;
  wildcard: string | null;
  item?: string;
}
interface Option {
  w: number;
  seq: Seq;
}
type Part =
  | string
  | { kind: "choice"; where: Where; options: Option[]; cumulative: number[] }
  | { kind: "draw"; where: Where; options: Option[]; min: number; max: number; sep: string };
type Seq = readonly Part[];
type Choice = Exclude<Part, string> & { kind: "choice" };
type Draw = Exclude<Part, string> & { kind: "draw" };
/** 글자 → 가중치. total은 가중치 합 */
interface Dist {
  weights: Map<string, bigint>;
  total: bigint;
}

class OverWork extends Error {}
type Spend = (n: number) => void;

const gcd = (a: bigint, b: bigint): bigint => {
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
};

/** 같은 글자를 합치면 결과가 짧아 길이로는 막히지 않으므로, 합치기 전의 가짓수와 길이만큼 작업량을 쓴다 */
function toDist(entries: Iterable<readonly [string, bigint]>, spend: Spend): Dist {
  const weights = new Map<string, bigint>();
  let g = 0n;
  for (const [s, w] of entries) {
    spend(1 + (s.length >> 2));
    weights.set(s, (weights.get(s) ?? 0n) + w);
  }
  for (const w of weights.values()) g = gcd(w, g);
  let total = 0n;
  for (const [s, w] of weights) {
    weights.set(s, w / g);
    total += w / g;
  }
  return { weights, total };
}

/** 되풀이 수를 limit 안에서 어림한다. 어긋남이 ROUGH_ERROR 이하인 가장 짧은 것, 없으면 limit. 어느 보기도 없애지 않는다 */
function roughCopies(d: Dist, limit: number, spend: Spend): Dist {
  const p = [...d.weights].map(([s, w]) => [s, Number(w) / Number(d.total)] as const);
  for (let n = p.length; ; n = Math.min(limit, Math.ceil(n * 1.1))) {
    const copies = p.map(([, x]) => Math.max(1, Math.round(x * n)));
    const sum = copies.reduce((a, c) => a + c, 0);
    const error = p.reduce((a, [, x], i) => a + Math.abs(x - copies[i]! / sum), 0) / 2;
    if (error <= ROUGH_ERROR || n >= limit) return toDist(p.map(([s], i) => [s, BigInt(copies[i]!)] as const), spend);
  }
}

/** 태그(쉼표로 나눈 조각) 중 bad가 든 것을 뺀다. */
const dropTags = (s: string, bad: string): string => (s.includes(bad) ? s.split(",").filter((t) => !t.includes(bad)).join(",") : s);

/** 확률이 num/den인 분포들을 섞는다. */
function mix(parts: readonly { num: bigint; den: bigint; dist: Dist }[], spend: Spend): Dist {
  let lcm = 1n;
  const reduced = parts.map(({ num, den, dist }) => {
    const d = den * dist.total;
    const g = gcd(num, d);
    lcm = (lcm / gcd(lcm, d / g)) * (d / g);
    return { num: num / g, den: d / g, dist };
  });
  const out: [string, bigint][] = [];
  for (const p of reduced) for (const [s, w] of p.dist.weights) out.push([s, w * p.num * (lcm / p.den)]);
  return toDist(out, spend);
}

/** 묶음 → NovelAI 프롬프트. 묶음은 전개할 수 있어야 한다(문법·참조·순환·깊이 오류면 그 오류를 돌려준다). */
export function toNaiPrompt(bundle: unknown, options: { rootWildcard?: string } = {}): NaiResult {
  // 사전 검사(SPEC 4.1)만 한다. toImpactPrompt와 같다: 전개 횟수를 0으로 막으면 검사를 통과한 묶음은 첫 전개에서 E_BUDGET으로 멈춘다.
  // 전개 상한은 seed마다 다르게 걸리므로 보지 않는다. 변환에는 따로 작업량 상한이 있다
  const check = expand(bundle, 0n, { limits: { maxExpansions: 0 } });
  if (!check.ok && check.error.code !== "E_BUDGET") return { ok: false, error: check.error };
  try {
    return convert(bundle as Parameters<typeof convert>[0], options.rootWildcard ?? null);
  } catch (e) {
    if (e instanceof OverWork) return { ok: false, error: { code: "E_BUDGET" } };
    throw e;
  }
}

function convert(b: { root: string; lock: Record<string, string>; docs: Record<string, unknown> }, rootWildcard: string | null): NaiResult {
  let work = 0;
  const spend: Spend = (n) => {
    if ((work += n) > WORK_LIMIT) throw new OverWork();
  };

  const warnings: NaiWarning[] = [];
  const seen = new Set<string>();
  const warn = (code: NaiWarningCode, at: Where) => {
    const key = `${code}:${at.hash}:${at.item ?? ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    warnings.push({ code, ...at });
  };

  // 1. 묶음 → 글자·선택·뽑기 나무. 같은 와일드카드는 한 번만 만들어 함께 쓴다

  const docs = new Map<string, ExpandDoc>();
  const docOf = (hash: string): ExpandDoc => {
    let d = docs.get(hash);
    if (!d) docs.set(hash, (d = expandDocSchema.parse(b.docs[hash])));
    return d;
  };

  const literal = (s: string, at: Where): string => {
    if (s.includes("|")) warn("W_PIPE", at);
    if (/[{}[\]]/.test(s)) warn("W_BRACKET", at);
    if (COMFY.test(s)) warn("W_COMFY", at);
    if (/[\r\n]/.test(s)) warn("W_NEWLINE", at);
    return s.replace(/\r\n|\r|\n/g, " ").replace(/\\([()])/g, "$1");
  };

  const choice = (opts: Option[], where: Where): Seq => {
    if (opts.length === 0) return [];
    if (opts.length === 1) return opts[0]!.seq;
    let sum = 0;
    return [{ kind: "choice", where, options: opts, cumulative: opts.map((o) => (sum += o.w)) }];
  };

  /** 차례로 잇는다. 나란한 글자는 합치고, 참조가 겹겹이 불어나는 묶음을 멈추도록 길이만큼 작업량을 쓴다 */
  const join = (seqs: Iterable<Seq>): Seq => {
    const out: Part[] = [];
    for (const seq of seqs) {
      for (const p of seq) {
        spend(typeof p === "string" ? 1 + (p.length >> 2) : 1);
        const last = out[out.length - 1];
        if (typeof p === "string" && typeof last === "string") out[out.length - 1] = last + p;
        else out.push(p);
      }
    }
    return out;
  };
  const nodes = (list: readonly Node[], at: Where): Seq =>
    join(list.map((nd): Seq => {
      if (nd.type === "text") return [literal(nd.value, at)];
      if (nd.type === "ref") return nd.kind === "w" ? wildcardOf(b.lock[nd.id]!, nd.id) : [];
      return choice(
        nd.alts.map((alt, i) => ({ w: nd.weights[i]!, alt })).filter((a) => a.w > 0).map((a) => ({ w: a.w, seq: nodes(a.alt, at) })),
        at,
      );
    }));

  const pool = (hash: string, wildcard: string | null, out: Option[]): Option[] => {
    for (const it of docOf(hash).items) {
      spend(1);
      const target = it.ref?.wildcard;
      if (target !== undefined && it.spread === true) {
        pool(b.lock[target]!, target, out);
        continue;
      }
      const w = it.w ?? 1;
      // 가중치 0과 주석 항목(SPEC 2.7)은 후보가 아니다
      if (w === 0 || isCommentItem(it)) continue;
      if (target !== undefined) {
        out.push({ w, seq: wildcardOf(b.lock[target]!, target) });
      } else {
        // 해석하고 나무로 만드는 일은 글자 수에 비례한다. 펼친 참조는 같은 글을 여러 번 해석한다
        spend((it.text ?? "").length);
        const p = parse(it.text ?? "", "stored");
        if (p.ok) out.push({ w, seq: nodes(p.nodes, { hash, wildcard, item: it.id }) });
      }
    }
    return out;
  };

  const built = new Map<string, Seq>();
  const wildcardOf = (hash: string, wildcard: string | null): Seq => {
    const key = `${wildcard ?? ""}:${hash}`;
    let seq = built.get(key);
    if (!seq) built.set(key, (seq = buildWildcard(hash, wildcard)));
    return seq;
  };
  const buildWildcard = (hash: string, wildcard: string | null): Seq => {
    const where: Where = { hash, wildcard };
    const opts = pool(hash, wildcard, []);
    const [min, max] = docOf(hash).select?.count ?? [1, 1];
    if (max === 0 || opts.length === 0) return [];
    if (min >= 1 && (max === 1 || opts.length === 1)) return choice(opts, where);
    const raw = docOf(hash).select?.sep ?? ", ";
    if (raw.includes("|")) warn("W_SEP", where);
    const sep = raw.includes("|") ? ", " : raw.replace(/\r\n|\r|\n/g, " ");
    if (min < opts.length) return [{ kind: "draw", where, options: opts, min, max, sep }];
    warn("W_ORDER", where);
    return join(opts.filter((o) => o.seq.length > 0).flatMap((o, i) => (i === 0 ? [o.seq] : [[sep], o.seq])));
  };

  // 2. 조합 수. 큰 수가 되면 상한 바로 위에서 멈춘다

  const CAP = NAI_COMBO_LIMIT + 1;
  const sizes = new Map<Exclude<Part, string>, number>();
  const sizeOf = (seq: Seq): number => {
    let n = 1;
    for (const p of seq) {
      if (n === CAP) break;
      if (typeof p !== "string") n = Math.min(CAP, n * partSize(p));
    }
    return n;
  };
  const partSize = (p: Exclude<Part, string>): number => {
    let n = sizes.get(p);
    if (n !== undefined) return n;
    // 보기마다 조합이 하나 이상이다
    if (p.options.length >= CAP) {
      sizes.set(p, CAP);
      return CAP;
    }
    const each = p.options.map((o) => sizeOf(o.seq));
    if (p.kind === "choice") {
      n = each.reduce((a, c) => a + c, 0);
    } else {
      // 순서 있는 비복원 추출: k개짜리 기본 대칭합 × k!
      const sym = [1];
      for (const c of each) for (let k = Math.min(sym.length, p.max); k >= 1; k--) sym[k] = Math.min(CAP, (sym[k] ?? 0) + sym[k - 1]! * c);
      n = 0;
      let factorial = 1;
      for (let k = 0; k <= Math.min(p.max, each.length); k++) {
        factorial = Math.min(CAP, factorial * Math.max(1, k));
        if (k >= p.min) n += sym[k]! * factorial;
      }
    }
    n = Math.min(CAP, n);
    sizes.set(p, n);
    return n;
  };

  // 3. 정확한 분포 (조합이 적을 때만 부른다)

  const distOfSeq = (seq: Seq): Dist => {
    let acc: Dist = { weights: new Map([["", 1n]]), total: 1n };
    for (const p of seq) {
      const d = typeof p === "string" ? { weights: new Map([[p, 1n]]), total: 1n } : distOfPart(p);
      const out: [string, bigint][] = [];
      spend(acc.weights.size * d.weights.size);
      for (const [a, wa] of acc.weights) for (const [c, wc] of d.weights) out.push([a + c, wa * wc]);
      acc = toDist(out, spend);
    }
    return acc;
  };
  const distOfPart = (p: Exclude<Part, string>): Dist => {
    const each = p.options.map((o) => distOfSeq(o.seq));
    if (p.kind === "choice") {
      const den = BigInt(p.cumulative[p.cumulative.length - 1]!);
      return mix(p.options.map((o, i) => ({ num: BigInt(o.w), den, dist: each[i]! })), spend);
    }
    const found: { num: bigint; den: bigint; dist: Dist }[] = [];
    const n = p.options.length;
    const used = new Array<boolean>(n).fill(false);
    const walk = (k: number, left: bigint, num: bigint, den: bigint, text: Dist) => {
      spend(1);
      // 개수는 min~max에서 고르게 고른 뒤 후보 수로 자른다
      const stop = k < p.min ? 0 : k === n ? p.max - k + 1 : k <= p.max ? 1 : 0;
      if (stop > 0) found.push({ num: num * BigInt(stop), den: den * BigInt(p.max - p.min + 1), dist: text });
      if (k === Math.min(n, p.max)) return;
      for (let i = 0; i < n; i++) {
        if (used[i]) continue;
        const w = BigInt(p.options[i]!.w);
        const next: [string, bigint][] = [];
        for (const [a, wa] of text.weights) for (const [c, wc] of each[i]!.weights) next.push([a !== "" && c !== "" ? a + p.sep + c : a + c, wa * wc]);
        used[i] = true;
        walk(k + 1, left - w, num * w, den * left, toDist(next, spend));
        used[i] = false;
      }
    };
    walk(0, p.options.reduce((a, o) => a + BigInt(o.w), 0n), 1n, 1n, { weights: new Map([["", 1n]]), total: 1n });
    return mix(found, spend);
  };

  // 4. 조합이 많을 때: 고정 seed로 뽑은 조합

  const rng = new SplitMix64(0n);
  const sampleSeq = (seq: Seq): string => {
    let out = "";
    for (const p of seq) {
      spend(typeof p === "string" ? 1 + (p.length >> 2) : 1);
      if (typeof p === "string") {
        out += p;
      } else if (p.kind === "choice") {
        const c = p.cumulative;
        const r = Number(bounded(rng, BigInt(c[c.length - 1]!)));
        let lo = 0;
        let hi = c.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (r < c[mid]!) hi = mid;
          else lo = mid + 1;
        }
        out += sampleSeq(p.options[lo]!.seq);
      } else {
        const k = Math.min(p.options.length, p.min + Number(bounded(rng, BigInt(p.max - p.min + 1))));
        spend((k + 1) * p.options.length);
        const picked = sampleWithoutReplacement(rng, p.options.map((o) => BigInt(o.w)), k).map((i) => sampleSeq(p.options[i]!.seq));
        out += picked.filter((s) => s !== "").join(p.sep);
      }
    }
    return out;
  };
  /** 조합이 share개 이하면 정확히, 아니면 share개를 뽑아 채운다. */
  const roughDist = (seq: Seq, share: number, at: Where): Dist => {
    if (sizeOf(seq) <= share) return distOfSeq(seq);
    warn("W_SAMPLED", at);
    return toDist(Array.from({ length: share }, () => [sampleSeq(seq), 1n] as const), spend);
  };

  // 5. 나무 → 글자와 한 겹 구간

  const segments: (string | string[])[] = [];
  let length = 0;
  const pushText = (s: string) => {
    if (s === "") return;
    spend((length += s.length) > WORK_LIMIT ? WORK_LIMIT + 1 : 1);
    const last = segments.length - 1;
    if (typeof segments[last] === "string") segments[last] += s;
    else segments.push(s);
  };
  const pushSection = (d: Dist, at: Where) => {
    // 구간 안의 글자 | 는 || 짝을 어긋나게 해 뒤의 구간까지 뒤집는다. 그 태그를 빼고, 남는 것이 없는 보기는 없앤다
    const kept = [...d.weights].map(([s, w]) => [dropTags(s, "|"), w, s] as const).filter(([t, , s]) => t.trim() !== "" || s.trim() === "");
    if (kept.length === 0) return;
    let dist = toDist(kept.map(([t, w]) => [t, w] as const), spend);
    if (dist.weights.size === 1) return pushText([...dist.weights.keys()][0]!);
    const limit = Math.max(COPY_LIMIT, dist.weights.size * 2);
    if (dist.total > BigInt(limit)) {
      warn("W_WEIGHT", at);
      dist = roughCopies(dist, limit, spend);
    }
    const out: string[] = [];
    for (const [s, w] of dist.weights) {
      spend((length += (s.length + 1) * Number(w)) > WORK_LIMIT ? WORK_LIMIT + 1 : Number(w));
      for (let i = 0n; i < w; i++) out.push(s);
    }
    segments.push(out);
  };
  const emitChoice = (p: Choice) => {
    if (partSize(p) <= NAI_COMBO_LIMIT) return pushSection(distOfPart(p), p.where);
    spend(p.options.length);
    const share = Math.max(4, Math.floor(NAI_COMBO_LIMIT / p.options.length));
    const den = BigInt(p.cumulative[p.cumulative.length - 1]!);
    pushSection(mix(p.options.map((o) => ({ num: BigInt(o.w), den, dist: roughDist(o.seq, share, p.where) })), spend), p.where);
  };
  const emitDraw = (p: Draw) => {
    if (partSize(p) <= NAI_COMBO_LIMIT) return pushSection(distOfPart(p), p.where);
    warn("W_COUNT", p.where);
    spend(p.options.length);
    const share = Math.max(4, Math.floor(NAI_COMBO_LIMIT / p.options.length));
    const den = p.options.reduce((a, o) => a + BigInt(o.w), 0n);
    const range = BigInt(p.max - p.min + 1);
    const parts = p.options.map((o) => ({ num: BigInt(o.w), den, dist: roughDist(o.seq, share, p.where) }));
    for (let k = 1; k <= Math.min(p.max, p.options.length); k++) {
      spend(parts.length);
      // k번째 것이 있을 확률 = 개수가 k 이상일 확률
      const present = k <= p.min ? range : BigInt(p.max - k + 1);
      // 꼭 나오는 것이면 구분자를 구간 밖에 한 번만 적는다
      const outside = present === range && !parts.some((x) => x.dist.weights.has(""));
      if (outside && k > 1) pushText(p.sep);
      const here = parts.map((x) => ({
        num: x.num * present,
        den: x.den * range,
        dist: k === 1 || outside ? x.dist : toDist([...x.dist.weights].map(([s, w]) => [s === "" ? s : p.sep + s, w] as const), spend),
      }));
      if (present < range) here.push({ num: range - present, den: range, dist: { weights: new Map([["", 1n]]), total: 1n } });
      pushSection(mix(here, spend), p.where);
    }
  };

  for (const p of wildcardOf(b.root, rootWildcard)) {
    if (typeof p === "string") pushText(p);
    else if (p.kind === "choice") emitChoice(p);
    else emitDraw(p);
  }

  const text = segments
    .map((s, i) => {
      if (typeof s === "string") return dropTags(s, "||");
      const before = segments[i - 1] ?? "";
      const after = segments[i + 1] ?? "";
      const atComma = typeof before === "string" && typeof after === "string" && /(^|,)\s*$/.test(before) && /^\s*(,|$)/.test(after);
      return "||" + s.map((o) => (o === "" ? (atComma ? "," : " ") : o)).join("|") + "||";
    })
    .join("");
  if (text.length > NAI_SIZE_WARN) warn("W_SIZE", { hash: b.root, wildcard: rootWildcard });
  return { ok: true, text, warnings };
}
