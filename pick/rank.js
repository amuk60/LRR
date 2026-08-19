// pick/rank.js — 줄 세우기 · 한 곳 뽑기 · 대안 2곳 · 완화 제안 (트랙 D)
//
// 계약: docs/exec-plans/active/plan.md 「모듈 계약」
//   rankAndPick(scoredCandidates, k, rngSeed) -> {picked, alternatives, top}
//   suggestRelaxation(ctx)                    -> [{step, newCtx}]
//
// Math.random() 은 쓰지 않는다. 같은 시드면 같은 결과가 나와야
// 9장 자동 테스트가 재현된다.

/** 상위 몇 곳을 뽑기 후보로 올릴지. 스펙 고정값 K=5. */
export const TOP_K = 5;

/** 화면에 같이 띄우는 대안 개수. S2 결과 화면이 "추천 1곳 + 대안 2곳" 이다. */
export const ALT_COUNT = 2;

/**
 * 몇 점 차이를 "큰 차이"로 볼 것인가. temp=1 일 때 이 점수만큼 벌어지면
 * 뽑힐 확률이 e배(약 2.7배) 된다. 작게 잡으면 1순위만 계속 나와
 * AC-10(최다출현 ≤ 0.6)이 깨진다. D5 의 30회 분포로 눈확인한다.
 */
export const SOFTMAX_SCALE = 20;

/** 완화 1단계에서 최대 이동시간에 더하는 분. 스펙 7장 "①이동시간+10분". */
export const RELAX_MINUTES = 10;

/** @typedef {{id:string, total:number, breakdown:{label:string,value:number}[]}} ScoredCandidate */

/**
 * mulberry32 — 32비트 시드 하나로 도는 의사난수 발생기.
 * 같은 seed 로 만들면 항상 같은 수열이 나온다.
 *
 * @param {number} seed 정수 시드
 * @returns {() => number} 부를 때마다 [0, 1) 실수를 주는 함수
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 문자열도 시드로 쓸 수 있게 32비트 정수로 접는다.
 * 시드를 사람이 읽는 말("2026-08-20-hungry")로 적어 두면
 * 테스트가 깨졌을 때 어느 시드였는지 눈으로 읽힌다.
 *
 * @param {string|number} seed
 * @returns {number} 32비트 부호없는 정수
 */
export function toSeed(seed) {
  if (typeof seed === 'number') return seed >>> 0;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < String(seed).length; i++) {
    h ^= String(seed).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// 세션 안에서 몇 번째 추천인지 세는 카운터.
// 시드를 "누가 만드나"가 어느 문서에도 없어서 여기서 공급한다.
// F 가 상수 시드를 넘기면 [골라줘] 를 몇 번 눌러도 같은 집만 나온다(AC-10 실패).
// Math.random() 은 금지이므로, 부를 때마다 증가하는 카운터를 시드로 쓴다.
let seedCounter = 0;

/**
 * 다음 추천에 쓸 시드. 부를 때마다 다르다.
 *
 * 시드를 사람이 읽는 말로 만들어 두면(예: "session#3") 로그만 보고
 * 몇 번째 추천이었는지 되짚을 수 있고, 그 값을 그대로 넣어 재현할 수 있다.
 *
 * @param {string} [base='session'] 시드 앞에 붙일 말
 * @returns {string} 예: "session#0", "session#1"
 */
export function nextSeed(base = 'session') {
  return `${base}#${seedCounter++}`;
}

/** 카운터를 0 으로. 테스트가 같은 수열을 다시 얻을 때 쓴다. */
export function resetSeedCounter() {
  seedCounter = 0;
}

/**
 * 점수순 상위 K개만 남긴다. (D2)
 *
 * 여기서 후보를 "버리는" 게 아니다 — 뽑기 단계에 올릴 줄을 세우는 것뿐이다.
 * 후보를 목록에서 없애는 일은 travel/ 의 하드필터만 한다(AC-22).
 * 총점이 음수여도 그대로 줄에 세운다. 순위만 내려갈 뿐이다.
 *
 * 동점은 id 사전순으로 가른다. localeCompare 는 환경마다 결과가 달라져
 * 시드를 고정한 의미가 없어지므로 쓰지 않는다.
 *
 * @param {ScoredCandidate[]} scoredCandidates
 * @param {number} [k=5] 남길 개수
 * @returns {ScoredCandidate[]} 총점 내림차순, 최대 k개
 */
export function topK(scoredCandidates, k = TOP_K) {
  // null·undefined·숫자 같은 건 애초에 후보가 아니다. 여기서 걸러야
  // picked 가 null 로 나오거나 대안 목록에 null 이 섞여 화면이 터지는 걸 막는다.
  // "점수로 후보를 없애는 것"과 다르다 — 점수가 낮아서 빼는 게 아니라
  // 후보 모양이 아닌 쓰레기를 빼는 것이다.
  const list = Array.isArray(scoredCandidates)
    ? scoredCandidates.filter((c) => c !== null && typeof c === 'object')
    : [];
  const size = Number.isFinite(k) ? Math.max(0, Math.floor(k)) : TOP_K;

  list.sort((a, b) => {
    const ta = Number.isFinite(a && a.total) ? a.total : -Infinity;
    const tb = Number.isFinite(b && b.total) ? b.total : -Infinity;
    if (ta !== tb) return tb - ta;
    const ia = String((a && a.id) ?? ''), ib = String((b && b.id) ?? '');
    return ia < ib ? -1 : ia > ib ? 1 : 0;
  });

  return list.slice(0, Math.min(size, list.length));
}

/**
 * softmax 확률 (D3)
 *
 * 점수 차이를 그대로 exp 에 넣으면 터진다. 총점은 0~100 자리이고
 * temp 는 0.5 까지 내려가므로 exp(100/0.5) = exp(200) 은 Infinity 다.
 * 그래서 두 가지를 한다:
 *
 *   1. 최고점을 뺀다 — 비율은 그대로고 overflow 만 사라진다.
 *   2. SOFTMAX_SCALE 로 나눈다 — "몇 점 차이를 큰 차이로 볼 것인가".
 *
 * temp 가 클수록 평평해진다(도전 1.4) = 더 다양하게 나온다.
 * 작을수록 쏠림이 세다(겁나배고픔 0.5) = 1순위가 자주 나온다.
 *
 * @param {ScoredCandidate[]} top 이미 줄 세운 후보들
 * @param {number} [temp=1] 모드 프리셋이 준 온도. 0 이하면 1 로 본다
 * @param {number} [scale=SOFTMAX_SCALE] 몇 점 차이를 큰 차이로 볼지.
 *        평소에는 건드리지 않는다. 진단 도구가 상수를 안 고치고
 *        여러 값을 시험해 보려고 열어 둔 문이다(demo.html 부록 3)
 * @returns {number[]} top 과 같은 길이, 합이 1 인 확률
 */
export function softmaxProbs(top, temp = 1, scale = SOFTMAX_SCALE) {
  const list = Array.isArray(top) ? top : [];
  if (list.length === 0) return [];

  const t = Number.isFinite(temp) && temp > 0 ? temp : 1;
  const s = Number.isFinite(scale) && scale > 0 ? scale : SOFTMAX_SCALE;
  const totals = list.map((c) => (Number.isFinite(c && c.total) ? c.total : -Infinity));
  const max = Math.max(...totals);
  if (!Number.isFinite(max)) return list.map(() => 1 / list.length);

  const weights = totals.map((v) =>
    Number.isFinite(v) ? Math.exp((v - max) / (t * s)) : 0);
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) return list.map(() => 1 / list.length);

  return weights.map((w) => w / sum);
}

/**
 * 확률표에서 하나를 고른다. 난수를 딱 한 번만 뽑는다 —
 * 같은 시드면 몇 번을 돌려도 같은 곳이 나와야 한다.
 *
 * @param {number[]} probs 합이 1 인 확률
 * @param {() => number} rand [0,1) 을 주는 시드 고정 RNG
 * @returns {number} 고른 인덱스. 빈 배열이면 -1
 */
export function pickIndex(probs, rand) {
  if (!Array.isArray(probs) || probs.length === 0) return -1;
  const x = rand();
  let acc = 0;
  for (let i = 0; i < probs.length; i++) {
    acc += probs[i];
    if (x < acc) return i;
  }
  return probs.length - 1;   // 부동소수점 오차로 끝까지 안 걸렸을 때
}

/**
 * 줄 세우고 한 곳 뽑는다.
 *
 * @param {ScoredCandidate[]} scoredCandidates
 * @param {number} [k=5]
 * @param {number|string} [rngSeed=0] 같은 시드 = 같은 결과
 * @param {number} [temp=1] score/MODE_PRESETS 가 준 온도 (tasks.md D3)
 * @returns {{picked: ScoredCandidate|null, alternatives: ScoredCandidate[],
 *            top: ScoredCandidate[], probs: number[]}}
 *          alternatives 는 뽑힌 곳을 뺀 상위 2곳(모자라면 있는 만큼)
 */
export function rankAndPick(scoredCandidates, k = TOP_K, rngSeed = 0, temp = 1) {
  const top = topK(scoredCandidates, k);
  const probs = softmaxProbs(top, temp);
  const idx = pickIndex(probs, mulberry32(toSeed(rngSeed)));
  const picked = idx >= 0 ? top[idx] : null;

  // 대안은 "뽑힌 곳을 뺀" 상위 2곳이다. top[0] 을 빼는 게 아니다 —
  // softmax 는 2·3순위를 뽑기도 하는데, 그때 top[0] 을 빼 버리면
  // 정작 가장 점수 높은 집이 화면에서 사라진다.
  // 인덱스로 빼는 이유: 같은 객체가 두 번 들어와도 정확히 하나만 빠진다.
  const alternatives = top.filter((_, i) => i !== idx).slice(0, ALT_COUNT);

  return { picked, alternatives, top, probs };
}

/**
 * 점수 분해 합계. 화면 카드가 "합 = 총점"인지 대조할 때 쓴다(AC-05).
 *
 * 읽기만 한다. breakdown 을 정렬하거나 합치거나 반올림하지 않는다 —
 * 그 순간 합이 총점과 어긋나고 AC-05 가 깨진다. 만드는 쪽은 score/ 다.
 *
 * @param {{label:string, value:number}[]} breakdown
 * @returns {number} value 합
 */
export function sumBreakdown(breakdown) {
  if (!Array.isArray(breakdown)) return 0;
  return breakdown.reduce((acc, line) =>
    acc + (Number.isFinite(line && line.value) ? line.value : 0), 0);
}

/**
 * 후보가 0개일 때 풀어 볼 조건을 순서대로 제안한다. (D7 / AC-20)
 *
 *   ① 최대 이동시간 +10분
 *   ② 가격대 해제
 *   ③ 세션 거부(이번에 "안 당겨" 누른 카테고리) 해제
 *
 * **편식(dislikedSubCategories)은 어떤 단계에도 들어가지 않는다.**
 * 못 먹는 걸 "조금만 참아 보라"고 미는 앱이 되기 때문이다(AC-16, AC-20).
 * [닫혀있어요]로 걸러진 가게(closedTodayIds)도 풀지 않는다 — 닫힌 건 취향이 아니라 사실이다.
 *
 * newCtx 는 **누적**이다. ②의 newCtx 에는 ①도 이미 들어 있다.
 * 부르는 쪽은 앞에서부터 하나씩 다시 필터해 보다가 후보가 나오면 멈추면 된다.
 *
 * 해당 없는 단계는 건너뛴다(가격대를 애초에 안 걸었으면 ②가 없다).
 * 원본 ctx 는 건드리지 않고 매번 새 객체를 만든다.
 *
 * @param {object} ctx travel/filters.js 의 FilterCtx
 * @returns {{step:string, newCtx:object}[]} 앞에서부터 시도할 완화안
 */
/**
 * 후보가 충분해질 때까지 완화안을 앞에서부터 적용한다.
 *
 * 후보가 1곳 나왔다고 멈추면 대안이 0~1곳뿐이라 AC-20(대안 2곳 이상)이 깨진다.
 * 그래서 "추천 1곳 + 대안 2곳 = 3곳"이 될 때까지 계속 푼다.
 * 다 풀어도 모자라면, 그때까지 가장 많이 나온 것을 쓴다 — 화면을 비우지 않는다.
 *
 * hardFilter 를 직접 부르지 않고 filterFn 으로 받는 이유:
 * travel/ 은 남의 폴더다. 여기서 import 하면 pick/ 이 travel/ 에 묶인다.
 * 부르는 쪽(shared/pipeline.js)이 넣어 주면 이 파일은 아무것도 몰라도 된다.
 *
 * @param {object} ctx FilterCtx
 * @param {(ctx:object) => object[]} filterFn 하드필터. ctx 를 받아 통과 후보를 준다
 * @param {number} [need=3] 이만큼 모이면 멈춘다 (추천 1 + 대안 2)
 * @returns {{candidates:object[], steps:{step:string,newCtx:object}[],
 *            appliedStep:object|null, appliedIndex:number, ctx:object}}
 */
export function relaxUntilEnough(ctx, filterFn, need = 1 + ALT_COUNT) {
  const first = filterFn(ctx) || [];
  if (first.length >= need) {
    return { candidates: first, steps: [], appliedStep: null, appliedIndex: -1, ctx };
  }

  const steps = suggestRelaxation(ctx);
  let best = first, bestCtx = ctx, bestStep = null, bestIndex = -1;

  for (let i = 0; i < steps.length; i++) {
    const got = filterFn(steps[i].newCtx) || [];
    if (got.length > best.length) {
      best = got; bestCtx = steps[i].newCtx; bestStep = steps[i]; bestIndex = i;
    }
    if (best.length >= need) break;
  }

  return { candidates: best, steps, appliedStep: bestStep, appliedIndex: bestIndex, ctx: bestCtx };
}

export function suggestRelaxation(ctx) {
  const base = (ctx && typeof ctx === 'object') ? ctx : {};
  const steps = [];
  let cur = { ...base };

  // ① 최대 이동시간 +10분
  const before = Number.isFinite(base.maxMinutes) ? base.maxMinutes : 0;
  cur = { ...cur, maxMinutes: before + RELAX_MINUTES };
  steps.push({
    step: `최대 이동시간을 ${before}분에서 ${before + RELAX_MINUTES}분으로 늘렸어요`,
    newCtx: cur,
  });

  // ② 가격대 해제 — 걸어 둔 게 있을 때만
  const priceLevels = Array.isArray(base.priceLevels) ? base.priceLevels : null;
  if (priceLevels && priceLevels.length > 0) {
    cur = { ...cur, priceLevels: [] };
    steps.push({ step: '가격대 조건을 풀었어요', newCtx: cur });
  }

  // ③ 세션 거부 해제 — 이번 세션에 "안 당겨"로 빠진 것들
  const cats = Array.isArray(base.sessionRejectedCategories) ? base.sessionRejectedCategories : [];
  const subs = Array.isArray(base.sessionRejectedSubCategories) ? base.sessionRejectedSubCategories : [];
  if (cats.length > 0 || subs.length > 0) {
    cur = { ...cur, sessionRejectedCategories: [], sessionRejectedSubCategories: [] };
    steps.push({
      step: `이번에 거부한 ${cats.length + subs.length}가지를 다시 후보에 넣었어요`,
      newCtx: cur,
    });
  }

  return steps;
}
