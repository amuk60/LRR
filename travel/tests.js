// travel/tests.js — AC-01, 02, 03, 04, 09 (트랙 B)
// shared/tests.js 가 이 파일을 import 해서 runSpecTests() 하나로 합친다.
// 개인 훅(.claude/hooks/travel-tests-hook.sh)도 이 파일의 runTravelTests() 를 자동 실행한다.

import { estimateMinutes } from './distance.js';
import { hardFilter } from './filters.js';

const USER_LAT = 37.5665;
const USER_LNG = 126.978;

// 위도 1도 ≈ 111km. lngOffset 은 사용자 위치 기준 대략적인 도보 거리를 만들기 위한 값.
function candidateAt(id, lngOffsetKm, overrides = {}) {
  return {
    id,
    name: id,
    category: '한식',
    sub_category: '일반',
    lat: USER_LAT,
    lng: USER_LNG + lngOffsetKm / 88.8, // 서울 위도 기준 경도 1도 ≈ 88.8km
    price_level: 1,
    open_hours: [[8, 21]],
    closed_days: [],
    tags: [],
    ...overrides,
  };
}

function baseCtx(overrides = {}) {
  return {
    userLat: USER_LAT,
    userLng: USER_LNG,
    transport: 'walk',
    maxMinutes: 15,
    nowHour: 12,
    nowDay: 'mon',
    mode: 'hungry',
    dislikedSubCategories: [],
    sessionRejectedCategories: [],
    sessionRejectedSubCategories: [],
    closedTodayIds: [],
    recentVisitStoreIds7d: [],
    ...overrides,
  };
}

function assertTest(id, condition, detail) {
  return { id, pass: !!condition, detail };
}

function testAC01_dislikedSubCategoryAlwaysZero() {
  const candidates = [
    candidateAt('near-seafood', 0.3, { sub_category: '해산물' }),
    candidateAt('near-normal', 0.3),
  ];
  const ctx = baseCtx({ dislikedSubCategories: ['해산물'] });
  const passed = hardFilter(candidates, ctx);
  const hasDisliked = passed.some((r) => r.sub_category === '해산물');
  return assertTest(
    'AC-01',
    passed.length === 1 && !hasDisliked,
    `편식(해산물) 후보 통과 수: ${passed.filter((r) => r.sub_category === '해산물').length} (0 이어야 함)`
  );
}

function testAC02_allPassedWithinMaxMinutes() {
  const candidates = [
    candidateAt('close', 0.3),
    candidateAt('mid', 1.5),
    candidateAt('far', 4),
  ];
  const ctx = baseCtx({ maxMinutes: 15 });
  const passed = hardFilter(candidates, ctx);
  const allWithin = passed.every((r) => r.estimated_minutes <= ctx.maxMinutes);
  return assertTest(
    'AC-02',
    passed.length > 0 && allWithin,
    `통과 후보 ${passed.length}곳, 전부 ${ctx.maxMinutes}분 이내: ${allWithin}`
  );
}

function testAC03_closedOutsideHoursAlwaysZero() {
  const candidates = [
    candidateAt('closed-day', 0.3, { closed_days: ['mon'] }),
    candidateAt('closed-hour', 0.3, { open_hours: [[0, 6]] }),
    candidateAt('open-normal', 0.3),
  ];
  const ctx = baseCtx({ nowHour: 12, nowDay: 'mon' });
  const passed = hardFilter(candidates, ctx);
  const onlyOpenPassed = passed.length === 1 && passed[0].id === 'open-normal';
  return assertTest(
    'AC-03',
    onlyOpenPassed,
    `통과 후보: ${passed.map((r) => r.id).join(', ') || '없음'} (open-normal 만 남아야 함)`
  );
}

function testAC04_challengeExcludesRecentVisit() {
  const candidates = [candidateAt('recent-visit', 0.3), candidateAt('never-visited', 0.3)];
  const ctx = baseCtx({ mode: 'challenge', recentVisitStoreIds7d: ['recent-visit'] });
  const passed = hardFilter(candidates, ctx);
  const excludesRecent = !passed.some((r) => r.id === 'recent-visit');
  return assertTest(
    'AC-04',
    passed.length === 1 && excludesRecent,
    `도전 모드 통과 후보: ${passed.map((r) => r.id).join(', ') || '없음'} (recent-visit 빠져야 함)`
  );
}

function testAC09_hungryAverageMinutesShorterThanGourmet() {
  const candidates = [
    candidateAt('d1', 0.3),
    candidateAt('d2', 1),
    candidateAt('d3', 2),
    candidateAt('d4', 3.5),
    candidateAt('d5', 5),
  ];
  const hungryCtx = baseCtx({ mode: 'hungry', maxMinutes: 10 });
  const gourmetCtx = baseCtx({ mode: 'gourmet', maxMinutes: 30 });

  const hungryPassed = hardFilter(candidates, hungryCtx);
  const gourmetPassed = hardFilter(candidates, gourmetCtx);

  const avg = (list) => list.reduce((sum, r) => sum + r.estimated_minutes, 0) / list.length;
  const hungryAvg = avg(hungryPassed);
  const gourmetAvg = avg(gourmetPassed);

  return assertTest(
    'AC-09',
    hungryPassed.length > 0 && gourmetPassed.length > 0 && hungryAvg < gourmetAvg,
    `겁나배고픔 평균 ${hungryAvg.toFixed(1)}분 vs 미식 평균 ${gourmetAvg.toFixed(1)}분`
  );
}

export function runTravelTests() {
  return [
    testAC01_dislikedSubCategoryAlwaysZero(),
    testAC02_allPassedWithinMaxMinutes(),
    testAC03_closedOutsideHoursAlwaysZero(),
    testAC04_challengeExcludesRecentVisit(),
    testAC09_hungryAverageMinutesShorterThanGourmet(),
  ];
}
