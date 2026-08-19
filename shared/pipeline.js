// shared/pipeline.js — 다섯 폴더를 한 줄로 꿰는 곳 (트랙 F · 통합자)
//
// SPEC 5장 파이프라인 순서를 여기서 지킨다. 이 순서는 협상 대상이 아니다:
//
//   하드필터 → 점수 → top-5 정렬 → softmax 뽑기 → 점수 분해 설명
//
// **하드필터는 후보를 없애고, 점수는 순위만 낮춘다.** 둘을 한 단계로 합치면
// AC-16/22 가 깨진다. 그래서 아래에서 scoreCandidate 는 절대 후보를 걸러내지 않는다.
//
// 다섯 폴더의 함수는 **부르기만** 한다. 동작이 이상하면 여기서 고치지 말고 담당자를 부른다.

import { getAllRestaurants } from '../restaurants/data.js';
import { hardFilter } from '../travel/filters.js';
import { scoreCandidate } from '../score/score.js';
import { rankAndPick, relaxUntilEnough, nextSeed, TOP_K } from '../pick/rank.js';

export { nextSeed };

// 위치 권한을 못 받았을 때 쓰는 기본 좌표 = 목데이터 48곳의 무게중심.
// F14 에서 실제 위치·수동 선택으로 대체한다(AC-23).
let fallbackCenter = null;

export function defaultLocation() {
  if (fallbackCenter) return fallbackCenter;
  const all = getAllRestaurants();
  fallbackCenter = {
    lat: all.reduce((sum, r) => sum + r.lat, 0) / all.length,
    lng: all.reduce((sum, r) => sum + r.lng, 0) / all.length,
  };
  return fallbackCenter;
}

/**
 * 브라우저에 위치를 물어본다 (F14 · AC-23).
 *
 * **절대 reject 하지 않는다.** 거부·실패·미지원·응답없음 어느 경우에도
 * {ok:false, reason} 으로 resolve 한다. 위치는 있으면 좋은 것이지, 없으면 앱이 멈출 이유가 아니다.
 * UI 가 아니라 여기 있는 이유: 화면을 띄우지 않고도 shared/tests.js 가 직접 검증할 수 있어야 한다.
 */
export function requestBrowserLocation({ timeoutMs = 5000 } = {}) {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ ok: false, reason: '이 브라우저는 위치를 지원하지 않아요' });
      return;
    }

    let settled = false;
    const done = (result) => { if (!settled) { settled = true; resolve(result); } };

    // 권한 창을 띄워 놓고 아무것도 안 누르면 콜백이 영영 안 온다. 그래서 직접 끊는다.
    setTimeout(() => done({ ok: false, reason: '위치 확인이 너무 오래 걸려요' }), timeoutMs + 500);

    try {
      navigator.geolocation.getCurrentPosition(
        (position) => done({
          ok: true,
          coords: { lat: position.coords.latitude, lng: position.coords.longitude },
        }),
        (error) => done({ ok: false, reason: error?.message || '위치 권한이 거부됐어요' }),
        { timeout: timeoutMs, maximumAge: 60000 },
      );
    } catch (error) {
      done({ ok: false, reason: '위치를 가져오지 못했어요' });
    }
  });
}

const DAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/**
 * 화면 상태 + 저장된 프로필 + 이번 세션 기록을 하드필터·점수가 읽는 ctx 한 덩어리로 만든다.
 *
 * @param {object} args
 * @param {object} args.state    S1 입력값 (mode, hangover, transport, maxMinutes)
 * @param {object} args.profile  restaurants/storage.js 가 준 Profile
 * @param {object} args.session  이번 세션에만 사는 것들 (거부 목록, 닫힌 곳)
 * @param {{lat:number,lng:number}} [args.location]
 * @param {Date} [args.now]      테스트에서 시각을 고정할 때 넘긴다
 */
export function buildContext({ state, profile, session, location, now = new Date() }) {
  const here = location ?? defaultLocation();

  return {
    userLat: here.lat,
    userLng: here.lng,

    transport: state.transport,
    maxMinutes: session.maxMinutesOverride ?? state.maxMinutes,
    mode: state.mode,
    hangover: state.hangover,

    nowHour: now.getHours(),
    nowDay: DAY_NAMES[now.getDay()],
    nowTs: now.getTime(),

    // 편식은 프로필에 저장된 값 그대로. 세션 거부와 **다른 층**이라 절대 섞지 않는다.
    dislikedSubCategories: profile.dislikedSubCategories ?? [],

    sessionRejectedCategories: session.rejectedCategories ?? [],
    sessionRejectedSubCategories: session.rejectedSubCategories ?? [],
    closedTodayIds: session.closedTodayIds ?? [],
    recentVisitStoreIds7d: recentVisitIds(profile, now),

    profile,
  };
}

/** 최근 7일 안에 간 가게 id 목록. `도전` 모드 하드필터와 Novelty 항이 쓴다. */
function recentVisitIds(profile, now) {
  const cutoff = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  return (profile.visitHistory ?? [])
    .filter((v) => v.ts >= cutoff)
    .map((v) => v.storeId);
}

/**
 * 추천 한 번.
 *
 * @param {object[]} candidates  식당 목록 (보통 getAllRestaurants())
 * @param {object} ctx           buildContext() 결과
 * @param {number} [rngSeed]     같은 시드 = 같은 결과. 자동 테스트 재현용이라 Math.random() 은 안 쓴다.
 * @returns {{
 *   picked: object|null, alternatives: object[], top: object[],
 *   candidateCount: number, relaxed: {step:string}|null, elapsedMs: number
 * }}
 */
export function recommend(candidates, ctx, rngSeed = 0) {
  const startedAt = performance.now();

  // 완화는 D 의 relaxUntilEnough 에 맡긴다. "후보 1곳 나왔으니 됐다" 로 멈추면
  // 대안이 0~1곳뿐이라 AC-20 이 깨진다 — 추천 1 + 대안 2 = 3곳까지 푼다.
  // 편식 해제는 어떤 단계에도 안 들어간다(suggestRelaxation 이 보장, AC-16/20).
  // hardFilter 를 함수로 넘기는 이유: pick/ 이 travel/ 을 몰라도 되게 하려는 D 의 설계다.
  const relax = relaxUntilEnough(
    ctx,
    (c) => hardFilter(candidates, { ...c, profile: ctx.profile }),
  );

  const survivors = relax.candidates;
  const workingCtx = { ...relax.ctx, profile: ctx.profile };
  const relaxed = relax.appliedStep;

  if (survivors.length === 0) {
    return {
      picked: null, alternatives: [], top: [],
      candidateCount: 0, relaxed, elapsedMs: performance.now() - startedAt,
    };
  }

  // 점수는 순위만 바꾼다. 여기서 filter 를 걸면 AC-22 가 깨진다.
  const scored = survivors.map((candidate) => ({
    ...candidate,
    ...scoreCandidate(candidate, workingCtx),
  }));

  const { picked, alternatives, top } = rankAndPick(scored, TOP_K, rngSeed);

  return {
    picked,
    alternatives,
    top,
    candidateCount: survivors.length,
    relaxed,
    elapsedMs: performance.now() - startedAt,
  };
}
