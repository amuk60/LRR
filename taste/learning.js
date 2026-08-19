/** @typedef {{categoryWeights:Record<string,number>, storeWeights:Record<string,number>,
 *  dislikedSubCategories:string[], visitHistory:{storeId:string,category:string,
 *  subCategory:string,ts:number}[], worldcupDone:boolean}} Profile */

// 이 폴더 CLAUDE.md의 표가 변화 크기의 전부다(임의로 바꾸지 않는다).
// 사전 신호는 가게 가중치를 건드리지 않는다 — SPEC.md 5장 표는 '안 당겨'에 가게 -3도
// 두지만, taste/CLAUDE.md 표는 카테고리만 명시하므로 폴더 규칙을 따른다.

const POST_STORE_DELTA = {
  tasty: 12,
  bad: -20,
  wait_green: 5,
  wait_red: -8,
};

const POST_CATEGORY_DELTA = {
  tasty: 4,
  bad: -5,
  wait_green: 0,
  wait_red: 0,
};

// 월드컵 우승 카테고리부터 순서대로 받는 시드 보너스. SPEC/CLAUDE.md 어디에도
// 구체적 수치가 없어("0→양수"만 요구), 순위가 낮을수록 작아지는 최소 구현으로 둔다.
const WORLDCUP_SEED_BONUS = [20, 12, 6];
const WORLDCUP_SEED_BONUS_FALLBACK = 4;

export function clamp(w) {
  return Math.max(-60, Math.min(60, w));
}

function cloneProfile(profile) {
  return {
    categoryWeights: { ...profile.categoryWeights },
    storeWeights: { ...profile.storeWeights },
    dislikedSubCategories: [...profile.dislikedSubCategories],
    visitHistory: [...profile.visitHistory],
    worldcupDone: profile.worldcupDone,
  };
}

/**
 * 사전 신호: 안 가보고 내린 거부 판단이라 약하게, 카테고리·이번 세션 위주로 반영한다.
 * @param {Profile} profile
 * @param {'too_far'|'not_today'|'ate_recently'} reason
 * @param {{category?:string, subCategory?:string, maxMinutes?:number}} target
 *   거부 당시의 세션 맥락. too_far는 maxMinutes, not_today는 category+subCategory,
 *   ate_recently는 category를 쓴다.
 * @returns {{profile:Profile, sessionEffects:object}} sessionEffects는 Profile에
 *   저장되지 않는 세션 한정 효과(최대 이동시간 축소, 이번 세션 제외 목록)와,
 *   화면에 보여줄 사유 1줄(message)을 담아 호출자(F)에게 넘긴다.
 */
export function applyPreSignal(profile, reason, target) {
  const next = cloneProfile(profile);

  if (reason === 'too_far') {
    const prevMax = target.maxMinutes;
    const newMax = Math.round(prevMax * 0.7);
    return {
      profile: next,
      sessionEffects: {
        maxMinutes: newMax,
        message: `최대 이동시간을 ${prevMax}분에서 ${newMax}분으로 줄였어요`,
      },
    };
  }

  if (reason === 'not_today') {
    const { category, subCategory } = target;
    next.categoryWeights[category] = (next.categoryWeights[category] ?? 0) - 6;
    return {
      profile: next,
      sessionEffects: {
        excludeSubCategory: subCategory,
        message: `'${subCategory}'는 이번엔 안 당긴다고 하셔서 빼고 추천할게요`,
      },
    };
  }

  if (reason === 'ate_recently') {
    const { category } = target;
    next.categoryWeights[category] = (next.categoryWeights[category] ?? 0) - 8;
    return {
      profile: next,
      sessionEffects: {
        excludeCategory: category,
        message: `'${category}'는 최근에 드셨다니 이번 세션엔 뺄게요`,
      },
    };
  }

  throw new Error(`applyPreSignal: unknown reason '${reason}'`);
}

/**
 * 사후 신호: 실제 방문 후 판단이라 강하게, 가게 위주로 반영한다.
 * @param {Profile} profile
 * @param {string} storeId
 * @param {string} category
 * @param {'tasty'|'bad'|'wait_green'|'wait_red'} feedback
 * @returns {Profile}
 */
export function applyPostSignal(profile, storeId, category, feedback) {
  const storeDelta = POST_STORE_DELTA[feedback];
  const categoryDelta = POST_CATEGORY_DELTA[feedback];
  if (storeDelta === undefined) {
    throw new Error(`applyPostSignal: unknown feedback '${feedback}'`);
  }

  const next = cloneProfile(profile);
  next.storeWeights[storeId] = clamp((next.storeWeights[storeId] ?? 0) + storeDelta);
  if (categoryDelta !== 0) {
    next.categoryWeights[category] = (next.categoryWeights[category] ?? 0) + categoryDelta;
  }
  return next;
}

/**
 * 최초 1회 이상형 월드컵 콜드스타트 시드. 승자 카테고리를 0→양수로 심는다.
 * @param {Profile} profile
 * @param {string[]} winnerCategories 선호 순(1위부터)으로 정렬된 카테고리 목록
 * @returns {Profile}
 */
export function seedFromWorldcup(profile, winnerCategories) {
  const next = cloneProfile(profile);
  winnerCategories.forEach((category, i) => {
    const bonus = WORLDCUP_SEED_BONUS[i] ?? WORLDCUP_SEED_BONUS_FALLBACK;
    next.categoryWeights[category] = (next.categoryWeights[category] ?? 0) + bonus;
  });
  next.worldcupDone = true;
  return next;
}
