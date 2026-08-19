// pick/pipeline-draft.js — shared/pipeline.js 의 초안 (트랙 D)
//
// tasks.md 「통2」의 담당은 D 인데 최종 파일은 shared/ 안에 있다.
// score/ 가 아직 없어서 지금은 붙일 수도 없다. 그래서 내 폴더에 먼저 만든다.
//
// score/ 가 올라오면 통합자가 이 파일을 shared/pipeline.js 로 옮기고,
// deps 를 인자로 받는 대신 위에서 import 하도록 두 줄만 바꾸면 끝난다:
//
//   import { hardFilter } from '../travel/filters.js';
//   import { scoreCandidate, MODE_PRESETS } from '../score/score.js';
//
// 지금 여기서 import 하지 않는 이유: pick/ 이 travel/·score/ 에 묶이면
// 저쪽 파일이 없거나 깨졌을 때 내 데모와 테스트까지 같이 죽는다.
// 의존성을 인자로 받으면 pick/ 은 저쪽을 몰라도 된다.

import {
  rankAndPick, relaxUntilEnough, nextSeed, sumBreakdown,
  TOP_K, ALT_COUNT,
} from './rank.js';

/**
 * @typedef {object} RecommendDeps
 * @property {(candidates:object[], ctx:object) => object[]} hardFilter  travel/filters.js
 * @property {(candidate:object, ctx:object) => {total:number, breakdown:{label:string,value:number}[]}} scoreCandidate  score/score.js
 * @property {Record<string, {temp?:number}>} [MODE_PRESETS]  score/score.js
 */

/**
 * 추천 한 번. 스펙 9장의 순서를 그대로 따른다.
 *
 *   하드필터 → (모자라면 완화) → 점수 → top-5 정렬 → softmax 뽑기 → 점수 분해
 *
 * 이 순서는 협상 대상이 아니다. 특히 **하드필터가 점수보다 먼저**다 —
 * 자격 미달(편식·영업시간·이동시간)과 감점은 다른 층이다(AC-16, AC-22).
 *
 * @param {object[]} candidates 후보 풀 (restaurants/data.js 의 48곳)
 * @param {object} ctx FilterCtx
 * @param {RecommendDeps} deps 남의 함수들. 여기서 import 하지 않고 받는다
 * @param {{k?:number, temp?:number, rngSeed?:string|number, need?:number}} [opts]
 * @returns {{picked:object|null, alternatives:object[], top:object[], probs:number[],
 *            relaxation:{steps:object[], appliedStep:object|null, appliedIndex:number},
 *            ctx:object, counts:{pool:number, passed:number}, seed:string|number}}
 */
export function recommend(candidates, ctx, deps, opts = {}) {
  if (!deps || typeof deps.hardFilter !== 'function') {
    throw new Error('recommend: deps.hardFilter 가 필요합니다 (travel/filters.js)');
  }
  if (typeof deps.scoreCandidate !== 'function') {
    throw new Error('recommend: deps.scoreCandidate 가 필요합니다 (score/score.js)');
  }

  const pool = Array.isArray(candidates) ? candidates : [];
  const k = Number.isFinite(opts.k) ? opts.k : TOP_K;
  const need = Number.isFinite(opts.need) ? opts.need : 1 + ALT_COUNT;

  // 온도는 모드 프리셋이 정한다. 프리셋이 아직 없거나 이름이 바뀌었을 때를 대비해
  // opts.temp 로 우회할 수 있게 열어 둔다.
  const temp = Number.isFinite(opts.temp)
    ? opts.temp
    : (deps.MODE_PRESETS && ctx && deps.MODE_PRESETS[ctx.mode] &&
       Number.isFinite(deps.MODE_PRESETS[ctx.mode].temp)
        ? deps.MODE_PRESETS[ctx.mode].temp
        : 1);

  // 시드를 안 주면 여기서 만든다. 안 그러면 [골라줘] 를 눌러도 계속 같은 집이 나온다.
  // 테스트는 opts.rngSeed 를 고정해서 재현한다.
  const seed = opts.rngSeed !== undefined && opts.rngSeed !== null
    ? opts.rngSeed
    : nextSeed();

  // 1) 하드필터 — 모자라면 완화까지. 후보 0곳으로 화면을 비우지 않는다(AC-20).
  const relaxed = relaxUntilEnough(ctx, (c) => deps.hardFilter(pool, c), need);
  const usedCtx = relaxed.ctx;

  // 2) 점수 — 하드필터를 통과한 것만 매긴다. 점수는 후보를 없애지 않는다(AC-22).
  const scored = relaxed.candidates.map((c) => {
    const s = deps.scoreCandidate(c, usedCtx) || {};
    return {
      ...c,
      total: Number.isFinite(s.total) ? s.total : 0,
      // breakdown 은 손대지 않고 그대로 얹는다. 정렬·반올림·합산 금지(AC-05).
      breakdown: Array.isArray(s.breakdown) ? s.breakdown : [],
    };
  });

  // 3) 줄 세우고 한 곳 뽑기
  const r = rankAndPick(scored, k, seed, temp);

  return {
    picked: r.picked,
    alternatives: r.alternatives,
    top: r.top,
    probs: r.probs,
    relaxation: {
      steps: relaxed.steps,
      appliedStep: relaxed.appliedStep,
      appliedIndex: relaxed.appliedIndex,
    },
    ctx: usedCtx,
    counts: { pool: pool.length, passed: scored.length },
    seed,
  };
}

/**
 * 화면에 그대로 띄울 수 있는 한 줄들. UI 는 F 소유라 문구만 만들어 준다.
 *
 * @param {ReturnType<typeof recommend>} result
 * @returns {{headline:string, why:string[], relaxNote:string|null, sumCheck:string}}
 */
export function describe(result) {
  if (!result || !result.picked) {
    return {
      headline: '조건에 맞는 곳을 못 찾았어요',
      why: [],
      relaxNote: null,
      sumCheck: '후보 0곳',
    };
  }
  const p = result.picked;
  const sum = sumBreakdown(p.breakdown);
  return {
    headline: `${p.name ?? p.id} (${Math.round(p.total)}점)`,
    why: p.breakdown.map((l) => `${l.value > 0 ? '+' : ''}${l.value} ${l.label}`),
    relaxNote: result.relaxation.appliedStep ? result.relaxation.appliedStep.step : null,
    sumCheck: `항목 합 ${sum} / 총점 ${p.total}` + (Math.abs(sum - p.total) <= 1 ? ' ✓' : ' ✗'),
  };
}
