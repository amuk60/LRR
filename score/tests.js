// score/tests.js — 트랙 C 가 책임지는 수용기준: AC-07, AC-08, AC-09
//
// shared/tests.js 가 이 파일을 import 해서 runSpecTests() 하나로 합친다.
// 집계에 들어가는 것은 SCORE_AC_TESTS 세 개(AC-07, AC-08, AC-09) 뿐이다.
// 아래 SCORE_SELF_CHECKS 는 내 폴더 안쪽 불변식이라 27개 집계에 넣지 않는다.
//
//   import { SCORE_AC_TESTS } from '../score/tests.js';
//   또는 import { runScoreTests } from '../score/tests.js';
//
// restaurants/data.js 가 아직 없어서 픽스처는 이 파일 안에 직접 만든다.
// 실제 48곳 목데이터가 들어오면 픽스처만 갈아 끼우면 된다(테스트 본문은 그대로).

import { MODE_PRESETS, SCORE_LABELS, scoreCandidate } from './score.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** 시각을 고정한다 — 확률·시간 의존 테스트는 재현 가능해야 한다 (SPEC 9장) */
const NOW = Date.UTC(2026, 7, 20, 3, 0, 0); // 2026-08-20 12:00 KST

/** 하드필터를 통과했다고 가정한 후보들 (Restaurant + estimated_minutes) */
const CANDIDATES = [
  { id: 'c1', name: '분식천국', category: '분식', sub_category: '김밥',
    price_level: 1, estimated_minutes: 3, tags: [] },
  { id: 'c2', name: '이모네 백반', category: '한식', sub_category: '백반',
    price_level: 3, estimated_minutes: 25, tags: [] },
  { id: 'c3', name: '파스타공방', category: '양식', sub_category: '파스타',
    price_level: 2, estimated_minutes: 15, tags: [] },
  { id: 'c4', name: '뼈해장국', category: '한식', sub_category: '국밥',
    price_level: 2, estimated_minutes: 12, tags: ['해장'] },
  { id: 'c5', name: '콩나물국밥', category: '한식', sub_category: '국밥',
    price_level: 2, estimated_minutes: 14, tags: ['해장', '혼밥'] },
  { id: 'c6', name: '탕수육집', category: '중식', sub_category: '탕수육',
    price_level: 2, estimated_minutes: 12, tags: ['기름진'] },
  { id: 'c7', name: '후라이드치킨', category: '치킨', sub_category: '치킨',
    price_level: 2, estimated_minutes: 14, tags: ['기름진'] },
  { id: 'c8', name: '돈까스집', category: '일식', sub_category: '돈까스',
    price_level: 2, estimated_minutes: 5, tags: [] },
];

/** restaurants/storage.js 의 loadProfile() 이 줄 모양과 같은 가짜 프로필 */
const PROFILE = {
  categoryWeights: { 한식: 50, 분식: 0, 중식: 0 },
  storeWeights: { c2: 50 },
  dislikedSubCategories: [],
  visitHistory: [
    { storeId: 'c8', category: '일식', subCategory: '돈까스', ts: NOW - 2 * MS_PER_DAY },
    { storeId: 'c2', category: '한식', subCategory: '백반', ts: NOW - 20 * MS_PER_DAY },
  ],
  worldcupDone: true,
};

/** 모드만 바꾸고 나머지는 전부 같게 둔다 (AC-07 의 "동일 조건") */
function ctxFor(mode, hangover = false) {
  return { mode, hangover, maxMinutes: 30, profile: PROFILE, pricePreference: 2, nowTs: NOW };
}

/** SPEC 파이프라인의 "Sort 상위 K=5" */
const TOP_K = 5;

/** 점수 순으로 줄을 세운다. 뽑기(softmax)는 pick/rank.js 몫이라 여기서는 정렬만 한다. */
function scoreAll(mode, hangover = false) {
  const ctx = ctxFor(mode, hangover);
  return CANDIDATES
    .map((c) => ({
      id: c.id, name: c.name, tags: c.tags, estimated_minutes: c.estimated_minutes,
      ...scoreCandidate(c, ctx),
    }))
    .sort((a, b) => b.total - a.total || a.id.localeCompare(b.id));
}

function averageTotalByTag(mode, tag, hangover) {
  const rows = scoreAll(mode, hangover).filter((r) => r.tags.includes(tag));
  return rows.reduce((sum, r) => sum + r.total, 0) / rows.length;
}

// ── AC-07 ───────────────────────────────────────────────────────
// "동일 조건, 모드만 바꿔 각 30회 실행 시 세 모드 1순위 집합이 최소 1곳 이상 다름"
// score.js 는 결정적(deterministic)이라 30회를 돌려도 1순위가 같다. 그래서 여기서는
// 30회 대신 세 모드의 1순위를 각각 구해 서로 다른지 본다.
// softmax 30회 뽑기의 흔들림까지 보는 것은 pick/rank.js 의 몫이다.
function testAC07() {
  const modes = Object.keys(MODE_PRESETS);
  const tops = modes.map((mode) => ({ mode, top: scoreAll(mode)[0] }));
  const distinct = new Set(tops.map((t) => t.top.id));
  const detail = tops.map((t) => `${MODE_PRESETS[t.mode].label}=${t.top.name}(${t.top.total})`).join(' / ');
  return {
    pass: distinct.size >= 2,
    detail: `후보 ${CANDIDATES.length}곳 · ${detail}`,
  };
}

// ── AC-08 ───────────────────────────────────────────────────────
// "숙취 ON 시 해장 태그 평균 점수 상승, 기름진 태그 평균 점수 하락"
function testAC08() {
  const rows = [];
  let pass = true;
  for (const mode of Object.keys(MODE_PRESETS)) {
    const haejangOff = averageTotalByTag(mode, '해장', false);
    const haejangOn = averageTotalByTag(mode, '해장', true);
    const greasyOff = averageTotalByTag(mode, '기름진', false);
    const greasyOn = averageTotalByTag(mode, '기름진', true);
    if (!(haejangOn > haejangOff) || !(greasyOn < greasyOff)) pass = false;
    rows.push(
      `${MODE_PRESETS[mode].label}: 해장 ${haejangOff}→${haejangOn}, 기름진 ${greasyOff}→${greasyOn}`
    );
  }
  return { pass, detail: rows.join(' / ') };
}

// ── AC-09 ───────────────────────────────────────────────────────
// "최대 이동시간 30분 동일 고정 시 겁나배고픔 결과 평균 이동시간이 미식보다 작음"
// 한도를 30분으로 똑같이 묶어야 Time 가중치(45 vs 10) 차이만 남는다.
// "결과" 는 SPEC 파이프라인의 상위 K=5 로 본다. softmax 로 그중 한 곳을 뽑는 것은
// pick/rank.js 몫이고, 뽑기 전 후보 집합의 평균이 이미 갈려 있어야 AC 가 성립한다.
function averageMinutesOfTop(mode) {
  const top = scoreAll(mode).slice(0, TOP_K);
  return top.reduce((sum, r) => sum + r.estimated_minutes, 0) / top.length;
}

function testAC09() {
  const hungry = averageMinutesOfTop('hungry');
  const gourmet = averageMinutesOfTop('gourmet');
  const names = (mode) => scoreAll(mode).slice(0, TOP_K).map((r) => `${r.name}(${r.estimated_minutes}분)`).join(', ');
  return {
    pass: hungry < gourmet,
    detail: `한도 30분 고정 · 상위 ${TOP_K} 평균 이동시간 겁나배고픔 ${hungry}분 < 미식 ${gourmet}분` +
      ` · 겁나배고픔[${names('hungry')}] · 미식[${names('gourmet')}]`,
  };
}

/** shared/tests.js 가 집계하는 것은 이 셋뿐이다 */
export const SCORE_AC_TESTS = [
  { id: 'AC-07', name: '모드만 바꾸면 1순위가 달라진다', run: testAC07 },
  { id: 'AC-08', name: '숙취 ON 시 해장↑ 기름진↓', run: testAC08 },
  { id: 'AC-09', name: '겁나배고픔 평균 이동시간 < 미식', run: testAC09 },
];

// ── 내 폴더 불변식 (27개 집계에 넣지 않는다) ──────────────────────

/** breakdown 합 === total (AC-05 의 전제. 어기면 D 트랙 카드가 깨진다) */
function checkBreakdownSum() {
  const bad = [];
  for (const mode of Object.keys(MODE_PRESETS)) {
    for (const hangover of [false, true]) {
      for (const c of CANDIDATES) {
        const { total, breakdown } = scoreCandidate(c, ctxFor(mode, hangover));
        const sum = breakdown.reduce((s, b) => s + b.value, 0);
        if (sum !== total) bad.push(`${mode}/${c.id}: ${sum} != ${total}`);
      }
    }
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.join(', ') : '모든 조합에서 합 = 총점' };
}

/** 가중치 0 인 항은 breakdown 에 없다 (AC-06). 겁나배고픔 모드의 새로움이 그 경우다. */
function checkZeroWeightTermHidden() {
  const labels = scoreCandidate(CANDIDATES[0], ctxFor('hungry')).breakdown.map((b) => b.label);
  const hasNovelty = labels.includes(SCORE_LABELS.Novelty);
  return {
    pass: !hasNovelty && labels.length >= 3,
    detail: `겁나배고픔 라벨 ${labels.length}개: ${labels.join(', ')}`,
  };
}

/** 최근 방문은 순위만 낮춘다 — 후보가 사라지지 않는다 (AC-22) */
function checkRecentPenaltyKeepsCandidate() {
  const withVisit = scoreCandidate(CANDIDATES[7], ctxFor('gourmet'));
  const noHistory = scoreCandidate(CANDIDATES[7], {
    ...ctxFor('gourmet'),
    profile: { ...PROFILE, visitHistory: [] },
  });
  const hasRecentLine = withVisit.breakdown.some((b) => b.label === SCORE_LABELS.Recent && b.value < 0);
  return {
    pass: hasRecentLine && withVisit.total < noHistory.total && withVisit.breakdown.length > 0,
    detail: `돈까스집 총점 ${noHistory.total} → ${withVisit.total} (후보는 그대로 남음)`,
  };
}

export const SCORE_SELF_CHECKS = [
  { id: 'C-01', name: 'breakdown 합 = total', run: checkBreakdownSum },
  { id: 'C-02', name: '가중치 0 항은 breakdown 에서 제외', run: checkZeroWeightTermHidden },
  { id: 'C-03', name: '최근 방문은 감점만, 제거 아님', run: checkRecentPenaltyKeepsCandidate },
];

/**
 * 혼자 확인할 때 쓴다. score/demo.html 콘솔에서 runScoreTests().
 * @param {boolean} includeSelfChecks 내 폴더 불변식까지 같이 돌릴지
 */
export function runScoreTests(includeSelfChecks = true) {
  const suite = includeSelfChecks ? [...SCORE_AC_TESTS, ...SCORE_SELF_CHECKS] : SCORE_AC_TESTS;
  const results = suite.map((t) => {
    let outcome;
    try {
      outcome = t.run();
    } catch (err) {
      outcome = { pass: false, detail: `예외: ${err && err.message}` };
    }
    return { id: t.id, name: t.name, pass: outcome.pass, detail: outcome.detail };
  });

  for (const r of results) {
    console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.id} ${r.name} — ${r.detail}`);
  }
  const passed = results.filter((r) => r.pass).length;
  console.log(`score/: ${passed}/${results.length} PASS`);
  return results;
}
