// score/score.js — 점수 매기기 (트랙 C)
//
// 계약: docs/exec-plans/active/plan.md 「모듈 계약」
//   export const MODE_PRESETS
//   export function scoreCandidate(candidate, ctx) -> { total, breakdown:[{label,value}] }
//
// 점수식 (SPEC 5.3절):
//   S(r) = [Wt·Taste + Wm·Time + Wq·Quality + Wd·Diversity + Wn·Novelty + Wp·Price]
//          × Hangover(tags) − Recent
//   각 항은 0~100 으로 정규화하고, 모드 가중치는 합이 100 이므로 100 으로 나눠 쓴다.
//
// 이 파일이 지키는 약속
//   - 점수는 순위만 낮춘다. 후보를 없애는 것은 travel/ 의 하드필터뿐이다.
//   - 모드 가중치가 0 인 항은 breakdown 에서 아예 뺀다 (AC-06).
//   - breakdown 값의 합은 언제나 total 과 같다. 반올림 보정은 마지막 항에서만 한다 (AC-05).

// ── 남의 폴더 것 (아직 파일이 없어 지금은 부르지 않는다) ──────────────
// travel/distance.js 의 estimateMinutes() 결과는 하드필터가 후보에
// estimated_minutes 로 붙여 준다(모듈 계약의 hardFilter 반환형). 그래서 여기서는
// 그 값을 읽기만 하고 거리 계산을 다시 하지 않는다.
// taste/learning.js 의 clamp() 는 가중치를 [-60,+60] 으로 묶는 쪽 책임이다.
// 여기서는 가중치 크기를 건드리지 않고, 0~100 으로 옮길 때만 범위를 지킨다.

/** 학습 가중치의 범위 (taste/learning.js 의 clamp 와 같은 값) */
const WEIGHT_MIN = -60;
const WEIGHT_MAX = 60;

/** 정보가 없을 때 쓰는 중립값 — 콜드스타트에서 특정 후보를 편들지 않기 위함 */
const NEUTRAL = 50;

/** 최근 방문 감점: 며칠 안을 "최근" 으로 보고, 몇 점을 깎는가 */
const RECENT_DAYS = 7;
const RECENT_PENALTY = 15;

/** Diversity: 최근 방문 몇 건까지 거슬러 보는가 */
const DIVERSITY_WINDOW = 5;

/** Novelty: 마지막 방문 뒤 며칠이 지나야 "다시 새것" 으로 보는가 */
const NOVELTY_FULL_DAYS = 60;

/** price_level 은 1~4 */
const PRICE_LEVEL_MAX = 4;
const PRICE_LEVEL_DEFAULT = 2;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** 숙취 배수를 정하는 태그 — 점수에 쓰는 태그는 이 둘뿐이다 (SPEC 6장) */
const TAG_HANGOVER_UP = '해장';
const TAG_HANGOVER_DOWN = '기름진';
const HANGOVER_UP_MULTIPLIER = 1.5;
const HANGOVER_DOWN_MULTIPLIER = 0.6;

/** breakdown 에 찍히는 이름. 라벨은 실제 계산 항에서만 나온다 (AC-06) */
export const SCORE_LABELS = {
  Taste: '취향 일치',
  Time: '이동시간',
  Quality: '맛 평가',
  Diversity: '다양성',
  Novelty: '새로움',
  Price: '가격대',
  Recent: '최근 방문',
};

/**
 * 모드별 가중치 프리셋 (SPEC 5.3절, 각 행 합 100).
 * temp 는 pick/rank.js 의 softmax 온도, defaultMaxMinutes 는 S1 의 기본 한도다.
 * recentPolicy: 'penalty' = 감점만, 'exclude' = 하드필터가 아예 뺀다(도전 모드).
 */
export const MODE_PRESETS = {
  hungry: {
    label: '겁나배고픔',
    weights: { Taste: 15, Time: 45, Quality: 15, Diversity: 5, Novelty: 0, Price: 20 },
    temp: 0.5,
    defaultMaxMinutes: 10,
    recentPolicy: 'penalty',
  },
  gourmet: {
    label: '미식',
    weights: { Taste: 35, Time: 10, Quality: 35, Diversity: 5, Novelty: 5, Price: 10 },
    temp: 0.7,
    defaultMaxMinutes: 30,
    recentPolicy: 'penalty',
  },
  challenge: {
    label: '도전',
    weights: { Taste: 10, Time: 15, Quality: 10, Diversity: 25, Novelty: 35, Price: 5 },
    temp: 1.4,
    defaultMaxMinutes: 30,
    recentPolicy: 'exclude',
  },
};

/** 점수 항의 계산 순서 — breakdown 에 찍히는 순서이기도 하다 */
const TERM_ORDER = ['Taste', 'Time', 'Quality', 'Diversity', 'Novelty', 'Price'];

// ── 작은 도구들 ──────────────────────────────────────────────────

function clampScore(v) {
  return Math.max(0, Math.min(100, v));
}

/**
 * 학습 가중치 [-60,+60] 를 점수 0~100 으로 옮긴다. 크기를 바꾸는 게 아니라 옮기기만 한다.
 * 범위를 벗어난 값이 오면 잘라 쓰되 한 번은 알린다 — taste/learning.js 의 clamp() 가
 * 안 걸렸거나, 저장소가 다른 범위를 쓰고 있다는 뜻이다. 잘린 만큼 학습이 죽는다.
 */
let rangeWarned = false;
function weightToScore(w) {
  if (!rangeWarned && (w < WEIGHT_MIN || w > WEIGHT_MAX)) {
    rangeWarned = true;
    console.warn(
      `[score] 가중치 ${w} 가 [${WEIGHT_MIN}, ${WEIGHT_MAX}] 밖입니다. 잘라서 계산합니다. ` +
      'taste/learning.js 의 clamp() 를 거쳤는지 확인하세요 — 넘친 만큼은 점수에 반영되지 않습니다.'
    );
  }
  return clampScore(((w - WEIGHT_MIN) / (WEIGHT_MAX - WEIGHT_MIN)) * 100);
}

function isNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

/** 최근 방문이 앞에 오도록 정렬한 사본 */
function visitsNewestFirst(profile) {
  const history = Array.isArray(profile.visitHistory) ? profile.visitHistory : [];
  return history.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0));
}

function daysSince(ts, nowTs) {
  return (nowTs - ts) / MS_PER_DAY;
}

// ── 6항 (각각 0~100) ────────────────────────────────────────────

/** Taste — 카테고리 선호 가중치. 월드컵 시드 + 누적 학습이 만든 값을 읽기만 한다. */
function termTaste(candidate, profile) {
  const w = (profile.categoryWeights || {})[candidate.category];
  return isNumber(w) ? weightToScore(w) : NEUTRAL;
}

/** Time — 한도 대비 얼마나 가까운가. 0분이면 100, 한도에 닿으면 0. */
function termTime(candidate, maxMinutes) {
  const minutes = candidate.estimated_minutes;
  if (!isNumber(minutes) || !isNumber(maxMinutes) || maxMinutes <= 0) return NEUTRAL;
  return clampScore(100 * (1 - minutes / maxMinutes));
}

/** Quality — 이 가게에 준 맛 피드백의 순가중치. 외부 평점은 쓰지 않는다. */
function termQuality(candidate, profile) {
  const w = (profile.storeWeights || {})[candidate.id];
  return isNumber(w) ? weightToScore(w) : NEUTRAL;
}

/** Diversity — 최근 먹은 카테고리와 다를수록 높다. 최근일수록 크게 깎인다. */
function termDiversity(candidate, profile) {
  const recent = visitsNewestFirst(profile).slice(0, DIVERSITY_WINDOW);
  const idx = recent.findIndex((v) => v.category === candidate.category);
  if (idx === -1) return 100;
  return clampScore((idx / DIVERSITY_WINDOW) * 100);
}

/** Novelty — 안 가 본 가게면 100, 다녀왔으면 시간이 지날수록 회복된다. */
function termNovelty(candidate, profile, nowTs) {
  const last = visitsNewestFirst(profile).find((v) => v.storeId === candidate.id);
  if (!last || !isNumber(last.ts)) return 100;
  return clampScore((daysSince(last.ts, nowTs) / NOVELTY_FULL_DAYS) * 100);
}

/** Price — 설정한 가격대와 가까울수록 높다. */
function termPrice(candidate, pricePreference) {
  const level = candidate.price_level;
  if (!isNumber(level)) return NEUTRAL;
  const diff = Math.abs(level - pricePreference);
  return clampScore(100 - (diff / (PRICE_LEVEL_MAX - 1)) * 100);
}

// ── 배수와 감점 ─────────────────────────────────────────────────

/**
 * 숙취 배수. 토글이 꺼져 있으면 언제나 1.0.
 * 두 태그가 같이 달려 있으면 해장 을 먼저 본다 — 해장 목적이 더 강한 신호다.
 */
export function hangoverMultiplier(candidate, hangoverOn) {
  if (!hangoverOn) return 1;
  const tags = Array.isArray(candidate.tags) ? candidate.tags : [];
  if (tags.includes(TAG_HANGOVER_UP)) return HANGOVER_UP_MULTIPLIER;
  if (tags.includes(TAG_HANGOVER_DOWN)) return HANGOVER_DOWN_MULTIPLIER;
  return 1;
}

/**
 * 최근 방문 감점. 음수를 돌려주거나 0 을 돌려준다.
 * 후보를 없애지 않는다 — 총점만 내려가고 목록에는 그대로 남는다 (AC-22).
 * 도전 모드는 하드필터가 이미 뺐으므로 여기서 또 깎지 않는다.
 *
 * 최근 방문인지는 두 곳 중 아무 데서나 읽는다 — 어느 쪽이 와도 같은 답이 나와야 한다.
 *   1) ctx.recentVisitStoreIds7d — 하드필터가 이미 계산해 둔 목록(FilterCtx 에 있다)
 *   2) profile.visitHistory      — 저장소 원본
 */
function recentPenalty(candidate, profile, ctx, nowTs, preset) {
  if (preset.recentPolicy === 'exclude') return 0;

  const fromCtx = Array.isArray(ctx.recentVisitStoreIds7d)
    && ctx.recentVisitStoreIds7d.includes(candidate.id);
  if (fromCtx) return -RECENT_PENALTY;

  const last = visitsNewestFirst(profile).find((v) => v.storeId === candidate.id);
  if (!last || !isNumber(last.ts)) return 0;
  if (daysSince(last.ts, nowTs) > RECENT_DAYS) return 0;
  return -RECENT_PENALTY;
}

/**
 * 프로필이 안 넘어오면 모든 후보가 중립 50 이 되어 학습이 통째로 무시된다.
 * 조용히 굴러가면 통합할 때 아무도 못 알아채므로 한 번만 크게 알린다.
 */
let profileWarned = false;
function resolveProfile(ctx) {
  if (ctx.profile) {
    // 프로필은 왔는데 학습 칸 이름이 다르면(= 저장소 쪽에서 키를 바꿨으면)
    // 역시 전부 중립 50 이 된다. 이것도 에러가 안 나서 조용히 넘어간다.
    const p = ctx.profile;
    if (!profileWarned && !p.categoryWeights && !p.storeWeights) {
      profileWarned = true;
      console.warn(
        '[score] ctx.profile 에 categoryWeights·storeWeights 가 둘 다 없습니다. ' +
        'restaurants/storage.js 의 Profile 키 이름을 확인하세요 — 학습이 반영되지 않습니다.'
      );
    }
    return p;
  }
  if (!profileWarned) {
    profileWarned = true;
    console.warn(
      '[score] ctx.profile 이 없습니다. Taste·Quality 가 중립 50 으로 고정되고 학습이 무시됩니다. ' +
      'pipeline 에서 loadProfile() 결과를 ctx.profile 로 넘겨 주세요.'
    );
  }
  return {};
}

/**
 * 모드 이름이 틀리면 조용히 `겁나배고픔` 으로 굴러간다 — 화면에서 `미식` 을 골랐는데
 * 점수는 `겁나배고픔` 으로 나오는 상황이라 AC-07·AC-09 가 통합 단계에서 깨진다.
 * 키는 'hungry' | 'gourmet' | 'challenge' 세 개뿐이다. 한글 라벨을 넘기면 안 된다.
 */
let modeWarned = false;
function resolvePreset(mode) {
  const preset = MODE_PRESETS[mode];
  if (preset) return preset;
  if (mode !== undefined && !modeWarned) {
    modeWarned = true;
    console.warn(
      `[score] 모르는 모드 '${mode}' 입니다. 겁나배고픔(hungry)으로 계산합니다. ` +
      `쓸 수 있는 값: ${Object.keys(MODE_PRESETS).join(' | ')}`
    );
  }
  return MODE_PRESETS.hungry;
}

// ── 본체 ────────────────────────────────────────────────────────

/**
 * 후보 하나에 점수와 그 이유를 붙인다.
 *
 * @param {object} candidate 하드필터를 통과한 후보 (Restaurant + estimated_minutes)
 * ctx 는 travel/filters.js 의 FilterCtx 를 그대로 넘겨도 되게 만들어 두었다.
 * FilterCtx 에 이미 있는 것: mode, maxMinutes, recentVisitStoreIds7d
 * FilterCtx 에 없어서 pipeline 이 더 넣어 줘야 하는 것: profile, hangover, (선택) pricePreference
 *
 * @param {object} ctx
 *   ctx.mode                 'hungry'|'gourmet'|'challenge' (기본 'hungry')     [FilterCtx 에 있음]
 *   ctx.maxMinutes           최대 이동시간 (없으면 모드 기본값)                  [FilterCtx 에 있음]
 *   ctx.recentVisitStoreIds7d 최근 7일 방문 가게 id 목록                         [FilterCtx 에 있음]
 *   ctx.profile              restaurants/storage.js 의 loadProfile() 결과        [pipeline 이 넣어야 함]
 *   ctx.hangover             숙취 토글 boolean                                   [pipeline 이 넣어야 함]
 *   ctx.pricePreference      원하는 price_level 1~4 (기본 2)
 *   ctx.nowTs                지금 시각 ms (테스트에서 고정용)
 * @returns {{total:number, breakdown:{label:string,value:number}[]}}
 */
export function scoreCandidate(candidate, ctx = {}) {
  const preset = resolvePreset(ctx.mode);
  const profile = resolveProfile(ctx);
  const nowTs = isNumber(ctx.nowTs) ? ctx.nowTs : Date.now();
  const maxMinutes = isNumber(ctx.maxMinutes) ? ctx.maxMinutes : preset.defaultMaxMinutes;
  const pricePreference = isNumber(ctx.pricePreference) ? ctx.pricePreference : PRICE_LEVEL_DEFAULT;
  const multiplier = hangoverMultiplier(candidate, ctx.hangover === true);

  const rawTerms = {
    Taste: termTaste(candidate, profile),
    Time: termTime(candidate, maxMinutes),
    Quality: termQuality(candidate, profile),
    Diversity: termDiversity(candidate, profile),
    Novelty: termNovelty(candidate, profile, nowTs),
    Price: termPrice(candidate, pricePreference),
  };

  // 반올림 전 실수값으로 먼저 줄을 만든다. 항마다 반올림하면 합이 총점과 어긋난다.
  const lines = [];
  for (const key of TERM_ORDER) {
    const weight = preset.weights[key];
    if (!weight) continue; // 가중치 0 인 항은 breakdown 에서 아예 뺀다 (AC-06)
    lines.push({
      label: SCORE_LABELS[key],
      exact: (weight / 100) * rawTerms[key] * multiplier,
    });
  }

  const penalty = recentPenalty(candidate, profile, ctx, nowTs, preset);
  if (penalty !== 0) {
    lines.push({ label: SCORE_LABELS.Recent, exact: penalty });
  }

  const exactTotal = lines.reduce((sum, line) => sum + line.exact, 0);
  const total = Math.round(exactTotal);

  const breakdown = lines.map((line) => ({ label: line.label, value: Math.round(line.exact) }));
  if (breakdown.length > 0) {
    // 반올림 오차는 마지막 항에서만 보정한다 → breakdown 합 === total (AC-05)
    const rounded = breakdown.reduce((sum, item) => sum + item.value, 0);
    breakdown[breakdown.length - 1].value += total - rounded;
  }

  return { total, breakdown };
}

// ── 통합용 입구 ──────────────────────────────────────────────────

let hangoverWarned = false;

/**
 * shared/pipeline.js 가 부르는 입구. 후보 전체에 점수를 붙여
 * pick/rank.js 가 그대로 먹을 수 있는 모양으로 돌려준다.
 *
 *   const scored = scoreAll(survivors, filterCtx, { profile, hangover });
 *   const { picked, alternatives, top } = rankAndPick(scored, 5, seed);
 *
 * 세 번째 인자를 따로 둔 이유: travel/filters.js 의 FilterCtx 에는 `profile` 도
 * `hangover` 도 없다. 그냥 FilterCtx 만 넘기면 에러 없이 학습과 숙취가 통째로
 * 죽는다(숙취 ON/OFF 순위가 똑같아지고 AC-08 이 깨진다). 그래서 넘겨야 할 것을
 * 시그니처에 드러내고, 빠지면 경고한다.
 *
 * **정렬도 뽑기도 하지 않는다.** 그건 pick/rank.js 몫이다.
 *
 * @param {object[]} candidates hardFilter() 를 통과한 후보들
 * @param {object} filterCtx    travel/filters.js 에 넘긴 ctx 를 그대로
 * @param {object} state        { profile, hangover, pricePreference?, nowTs? }
 * @returns {object[]} 후보 + { total, breakdown } 을 합친 배열 (입력 순서 그대로)
 */
export function scoreAll(candidates, filterCtx = {}, state = {}) {
  if (!('hangover' in state) && !('hangover' in filterCtx) && !hangoverWarned) {
    hangoverWarned = true;
    console.warn(
      '[score] hangover 가 없습니다. 숙취 배수가 항상 ×1.0 이 되어 토글이 죽고 AC-08 이 깨집니다. ' +
      'S1 의 숙취 토글 값을 scoreAll(..., { profile, hangover }) 로 넘겨 주세요.'
    );
  }
  const ctx = { ...filterCtx, ...state };
  return candidates.map((c) => ({ ...c, ...scoreCandidate(c, ctx) }));
}
