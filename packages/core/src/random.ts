// 난수와 하위 seed (SPEC 6절). 모든 연산은 mod 2^64.

const MASK = (1n << 64n) - 1n;
const TWO64 = 1n << 64n;
const GOLDEN = 0x9e3779b97f4a7c15n;

export function mix64(z: bigint): bigint {
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK;
  return z ^ (z >> 31n);
}

export function fnv1a64(bytes: Uint8Array): bigint {
  let h = 0xcbf29ce484222325n;
  for (const b of bytes) h = ((h ^ BigInt(b)) * 0x100000001b3n) & MASK;
  return h;
}

const utf8 = new TextEncoder();
const labelHash = new Map<string, bigint>();

/** derive(s, label) = mix64(s ⊕ mix64(fnv1a64(UTF-8(label)))) */
export function derive(s: bigint, label: string): bigint {
  let m = labelHash.get(label);
  if (m === undefined) {
    m = mix64(fnv1a64(utf8.encode(label)));
    labelHash.set(label, m);
  }
  return mix64(s ^ m);
}

/** H(seed, [l1, …, ln]): derive를 경로를 따라 접는다. */
export function H(seed: bigint, labels: readonly string[]): bigint {
  let s = seed;
  for (const l of labels) s = derive(s, l);
  return s;
}

export class SplitMix64 {
  private state: bigint;
  constructor(seed: bigint) {
    this.state = seed & MASK;
  }
  next(): bigint {
    this.state = (this.state + GOLDEN) & MASK;
    return mix64(this.state);
  }
}

/** [0, n) 안의 정수. 1 ≤ n ≤ 2^64. n = 1이어도 next()를 한 번 부른다. */
export function bounded(rng: SplitMix64, n: bigint): bigint {
  if (n < 1n || n > TWO64) throw new RangeError(`bounded: n out of range: ${n}`);
  const threshold = (TWO64 - n) % n;
  for (;;) {
    const x = rng.next();
    if (x >= threshold) return x % n;
  }
}

/**
 * 가중치 비복원 추출 (6.4절). weights는 이미 정렬된 후보의 가중치(합 > 0, 0인 후보는 뽑히지 않는다)이고,
 * 뽑힌 순서대로 원래 인덱스를 돌려준다. k가 후보 수보다 크면 후보 수로 자른다.
 */
export function sampleWithoutReplacement(rng: SplitMix64, weights: readonly bigint[], k: number): number[] {
  const left = weights.map((w, i) => ({ w, i }));
  const picks: number[] = [];
  const m = Math.min(k, weights.length);
  for (let n = 0; n < m; n++) {
    let total = 0n;
    for (const c of left) total += c.w;
    let r = bounded(rng, total);
    for (let j = 0; j < left.length; j++) {
      const c = left[j]!;
      if (r < c.w) {
        picks.push(c.i);
        left.splice(j, 1);
        break;
      }
      r -= c.w;
    }
  }
  return picks;
}

/** 이보다 많이 뽑으면 누적합 트리를 쓴다 */
const TREE_FROM = 16;

/**
 * sampleWithoutReplacement와 결과가 같고 빠르다. 가중치를 number로 받는다(0 이상의 정수).
 * 그쪽은 뽑을 때마다 후보를 모두 훑어서, 항목 5,000개를 모두 뽑는 문서 하나에 0.2초가 걸린다.
 */
export function sampleIndices(rng: SplitMix64, weights: readonly number[], k: number): number[] {
  const n = weights.length;
  let total = 0;
  for (const w of weights) total += w;
  // 합이 2^53을 넘으면 number로 정확히 셀 수 없다
  if (total > Number.MAX_SAFE_INTEGER) return sampleWithoutReplacement(rng, weights.map(BigInt), k);
  const m = Math.min(k, n);
  const picks: number[] = [];
  if (m <= TREE_FROM) {
    const left = m > 1 ? weights.slice() : weights;
    for (let c = 0; c < m; c++) {
      let r = Number(bounded(rng, BigInt(total)));
      let i = 0;
      while (r >= left[i]!) r -= left[i++]!;
      picks.push(i);
      total -= left[i]!;
      if (m > 1) (left as number[])[i] = 0; // 뺀 것은 가중치 0과 같다: r < 0일 수 없어 다시 뽑히지 않는다
    }
    return picks;
  }
  // 펜윅 트리: tree[i]는 i에서 끝나는 lowbit(i)개의 합
  const tree = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) {
    tree[i]! += weights[i - 1]!;
    const up = i + (i & -i);
    if (up <= n) tree[up]! += tree[i]!;
  }
  const top = 1 << (31 - Math.clz32(n));
  for (let c = 0; c < m; c++) {
    let r = Number(bounded(rng, BigInt(total)));
    // 앞에서부터의 합이 r보다 커지는 첫 후보
    let i = 0;
    for (let step = top; step > 0; step >>= 1) {
      if (i + step <= n && tree[i + step]! <= r) r -= tree[(i += step)]!;
    }
    picks.push(i);
    const w = weights[i]!;
    total -= w;
    for (let j = i + 1; j <= n; j += j & -j) tree[j]! -= w;
  }
  return picks;
}
