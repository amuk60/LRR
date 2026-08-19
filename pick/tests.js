// pick/tests.js — 트랙 D 담당 수용기준: AC-05, AC-06, AC-10, AC-20, AC-22
//
// shared/tests.js 가 이 파일을 import 해서 runSpecTests() 하나로 합친다(통합자 몫).
// 여기서는 트랙 D 몫만 확인한다. 다른 트랙 파일에 의존하지 않도록
// 픽스처를 이 파일 안에 두었다 — 아직 restaurants/ score/ 가 없어도 돌아간다.
//
// 반환 모양: [{ id, name, pass, detail }]
//   id     'AC-05' 같은 수용기준 번호
//   pass   true/false
//   detail 사람이 읽는 한 줄 (실패했을 때 무엇이 어긋났는지 보이게)

import {
  rankAndPick, topK, suggestRelaxation, relaxUntilEnough, sumBreakdown,
  mulberry32, toSeed, nextSeed, resetSeedCounter,
} from './rank.js';

// ── 픽스처 ────────────────────────────────────────────────

/** breakdown 을 먼저 적고 총점은 그 합으로 만든다 — score/ 의 계약과 같은 방식 */
const card = (id, name, sub_category, lines, minutes = 9) => ({
  id, name, sub_category, estimated_minutes: minutes,
  total: lines.reduce((a, l) => a + l.value, 0),
  breakdown: lines,
});

const CARDS = [
  card('t-01', '학관 분식', '김밥', [
    { label: '취향 일치', value: 30 }, { label: '도보 7분', value: 45 },
    { label: '평점', value: 12 }, { label: '새로운 곳', value: 8 },
    { label: '어제 비슷한 음식', value: -12 },
  ], 7),
  card('t-02', '양평해장국', '국밥', [
    { label: '취향 일치', value: 24 }, { label: '도보 11분', value: 38 },
    { label: '평점', value: 15 }, { label: '새로운 곳', value: 5 },
  ], 11),
  card('t-03', '멘야 하나비', '라멘', [
    { label: '취향 일치', value: 18 }, { label: '도보 9분', value: 40 },
    { label: '평점', value: 10 },
  ], 9),
  card('t-04', '왕산곱창', '곱창', [
    { label: '취향 일치', value: 12 }, { label: '도보 13분', value: 30 },
    { label: '평점', value: 8 },
  ], 13),
  card('t-05', '고기굽는남자', '삼겹살', [
    { label: '취향 일치', value: 20 }, { label: '도보 8분', value: 34 },
    { label: '평점', value: 9 },
  ], 8),
];

/** 임의 점수 후보 — Math.random() 금지라 시드 고정 RNG 로 만든다 */
function makeScored(n, dataSeed) {
  const rand = mulberry32(toSeed(dataSeed));
  return Array.from({ length: n }, (_, i) => ({
    id: `s-${String(i + 1).padStart(2, '0')}`,
    total: Math.round(55 + (rand() - 0.5) * 40),
    breakdown: [
      { label: '취향 일치', value: 20 }, { label: '이동', value: 20 }, { label: '평점', value: 15 },
    ],
  }));
}

const CTX_0 = {
  userLat: 37.3, userLng: 127.1, transport: 'walk', maxMinutes: 5,
  nowHour: 12, nowDay: 'tue', mode: 'hungry',
  dislikedSubCategories: ['양고기', '해산물'],
  sessionRejectedCategories: ['중식'], sessionRejectedSubCategories: ['라멘'],
  closedTodayIds: ['t-09'], recentVisitStoreIds7d: [],
  priceLevels: [1, 2],
};

// ── 테스트 ────────────────────────────────────────────────

/** AC-05 카드는 기여 항목 3개 이상을 부호·정수로, 합이 총점과 ±1 이내 */
function ac05() {
  const r = rankAndPick(CARDS, 5, '2026-08-20', 0.7);
  const shown = [r.picked, ...r.alternatives];
  const bad = shown.filter((c) =>
    c.breakdown.length < 3 ||
    !c.breakdown.every((l) => Number.isInteger(l.value)) ||
    Math.abs(sumBreakdown(c.breakdown) - c.total) > 1);
  return {
    pass: shown.length === 3 && bad.length === 0,
    detail: `카드 ${shown.length}장 · ` +
      shown.map((c) => `${c.id}(항목 ${c.breakdown.length}, 합 ${sumBreakdown(c.breakdown)}/총점 ${c.total})`).join(' ') +
      (bad.length ? ` · 어긋난 카드: ${bad.map((c) => c.id).join(',')}` : ''),
  };
}

/** AC-06 라벨은 실제 계산 항에서 나온다 — 항을 끄면 라벨도 사라진다 */
function ac06() {
  const OFF = '새로운 곳';
  const before = rankAndPick(CARDS, 5, '2026-08-20', 0.7);
  const hadLabel = CARDS.some((c) => c.breakdown.some((l) => l.label === OFF));

  const off = CARDS.map((c) => {
    const lines = c.breakdown.filter((l) => l.label !== OFF);
    return { ...c, breakdown: lines, total: lines.reduce((a, l) => a + l.value, 0) };
  });
  const after = rankAndPick(off, 5, '2026-08-20', 0.7);
  const shown = [after.picked, ...after.alternatives];

  // 1) 껐더니 라벨이 사라졌다  2) 껐어도 합=총점은 여전히 맞는다
  // 3) rank.js 는 breakdown 을 원본 그대로 넘긴다(가공 금지)
  const gone = !shown.some((c) => c.breakdown.some((l) => l.label === OFF));
  const stillSums = shown.every((c) => Math.abs(sumBreakdown(c.breakdown) - c.total) <= 1);
  const passthrough = [before.picked, ...before.alternatives]
    .every((c) => c.breakdown === CARDS.find((f) => f.id === c.id).breakdown);

  return {
    pass: hadLabel && gone && stillSums && passthrough,
    detail: `"${OFF}" 항 끄기 전 존재=${hadLabel}, 끈 뒤 카드에 없음=${gone}, ` +
      `합계 유지=${stillSums}, 원본 참조 전달=${passthrough}`,
  };
}

/** AC-10 동일 입력 30회에 1순위 3종 이상, 최다 출현 0.6 이하 */
function ac10() {
  const results = [];
  for (const dataSeed of ['fixture-1', 'fixture-2', 'fixture-3']) {
    for (const temp of [0.5, 0.7, 1.4]) {
      const list = makeScored(12, dataSeed);
      const counts = new Map();
      for (let s = 1; s <= 30; s++) {
        const id = rankAndPick(list, 5, s, temp).picked.id;
        counts.set(id, (counts.get(id) || 0) + 1);
      }
      const sorted = [...counts].sort((a, b) => b[1] - a[1]);
      results.push({ dataSeed, temp, kinds: sorted.length, ratio: sorted[0][1] / 30 });
    }
  }
  const bad = results.filter((r) => !(r.kinds >= 3 && r.ratio <= 0.6));
  const worst = results.reduce((a, b) => (b.ratio > a.ratio ? b : a));

  // 시드를 누가 주는가 — 매번 같은 시드가 들어오면 위 분포는 의미가 없다.
  // nextSeed() 는 부를 때마다 달라야 하고, 카운터를 되돌리면 같은 수열이어야 한다.
  resetSeedCounter();
  const seedsA = Array.from({ length: 30 }, () => nextSeed());
  resetSeedCounter();
  const seedsB = Array.from({ length: 30 }, () => nextSeed());
  const allDifferent = new Set(seedsA).size === 30;
  const reproducible = seedsA.every((v, i) => v === seedsB[i]);
  const seedsVary = new Set(seedsA.map((s) => rankAndPick(makeScored(12, 'fixture-1'), 5, s, 0.7).picked.id)).size >= 3;

  return {
    pass: bad.length === 0 && allDifferent && reproducible && seedsVary,
    detail: `${results.length}조합(점수시드 3 × temp 3) · 최악 = ${worst.dataSeed}/temp ${worst.temp}: ` +
      `${worst.kinds}종, 최다 ${(worst.ratio * 100).toFixed(0)}%` +
      (bad.length ? ` · 미달 ${bad.length}건` : '') +
      ` · nextSeed 30개 전부 다름=${allDifferent}, 리셋 후 재현=${reproducible}, 그 시드로 1순위 3종↑=${seedsVary}`,
  };
}

/** AC-20 후보 0개면 완화 제안 + 대안 2곳 이상, 편식은 완화 대상 제외 */
function ac20() {
  const steps = suggestRelaxation(CTX_0);

  // 편식이 어느 단계에서도 안 풀리는지
  const dislikedKept = steps.every((s) =>
    JSON.stringify(s.newCtx.dislikedSubCategories) === JSON.stringify(CTX_0.dislikedSubCategories));
  // 완화 조건이 문구로 명시되는지
  const labelled = steps.length > 0 && steps.every((s) => typeof s.step === 'string' && s.step.length > 0);
  // 순서: ①이동시간 ②가격대 ③세션거부
  const ordered = steps[0].newCtx.maxMinutes === CTX_0.maxMinutes + 10 &&
    (steps[1] ? steps[1].newCtx.priceLevels.length === 0 : true) &&
    (steps[2] ? steps[2].newCtx.sessionRejectedCategories.length === 0 : true);
  // 닫힌 가게는 계속 제외
  const closedKept = steps.every((s) =>
    JSON.stringify(s.newCtx.closedTodayIds) === JSON.stringify(CTX_0.closedTodayIds));

  // 완화 후 대안 2곳이 실제로 나오는지 (편식 가게는 끝까지 안 나온다)
  const pool = [
    ...CARDS,
    card('t-90', '양고기 명가', '양고기', [
      { label: '취향 일치', value: 40 }, { label: '도보 6분', value: 44 }, { label: '평점', value: 14 },
    ], 6),
    card('t-91', '바다회집', '해산물', [
      { label: '취향 일치', value: 38 }, { label: '도보 7분', value: 42 }, { label: '평점', value: 13 },
    ], 7),
  ];
  const filter = (ctx) => pool.filter((c) =>
    c.estimated_minutes <= ctx.maxMinutes &&
    !ctx.dislikedSubCategories.includes(c.sub_category) &&
    !ctx.sessionRejectedSubCategories.includes(c.sub_category));

  // 완화 루프는 relaxUntilEnough 가 갖고 있다 — 여기서 다시 쓰지 않는다.
  // "추천 1 + 대안 2 = 3곳"까지 계속 푸는 규칙도 그 안에 있다.
  const startedEmpty = filter(CTX_0).length === 0;
  const relaxed = relaxUntilEnough(CTX_0, filter);
  const passed = relaxed.candidates;
  const r = passed.length ? rankAndPick(passed, 5, '2026-08-20', 0.7) : { picked: null, alternatives: [] };
  const leaked = [r.picked, ...r.alternatives].filter(Boolean)
    .filter((c) => CTX_0.dislikedSubCategories.includes(c.sub_category));

  return {
    pass: startedEmpty && steps.length > 0 && dislikedKept && labelled && ordered && closedKept &&
      r.alternatives.length >= 2 && leaked.length === 0,
    detail: `처음 통과 후보 0곳=${startedEmpty} · 완화 ${steps.length}단계 · 편식 유지=${dislikedKept} · ` +
      `순서 정상=${ordered} · 완화 후 통과 ${passed.length}곳 → 대안 ${r.alternatives.length}곳 · ` +
      `편식 유출 ${leaked.length}건`,
  };
}

/** AC-22 20회 페르소나로 점수가 깎여도 후보 1곳 이상 — 감점은 후보를 없애지 않는다 */
function ac22() {
  // 부정 피드백을 20번 맞아 가게 가중치가 -60 클램프까지 내려가고
  // 카테고리 감점까지 겹쳐 총점이 음수가 된 상황을 흉내 낸다.
  // 총점이 전부 음수여도 줄에서 사라지면 안 된다(제거는 hard filter 만).
  const wrecked = CARDS.map((c, i) => {
    const lines = [...c.breakdown, { label: '부정 피드백 누적', value: -100 - i * 5 }];
    return { ...c, breakdown: lines, total: lines.reduce((a, l) => a + l.value, 0) };
  });
  const allNegative = wrecked.every((c) => c.total < 0);
  const top = topK(wrecked, 5);
  const r = rankAndPick(wrecked, 5, '2026-08-20', 0.7);
  const probsOk = r.probs.length === top.length && r.probs.every((p) => p > 0) &&
    Math.abs(r.probs.reduce((a, b) => a + b, 0) - 1) < 1e-9;

  return {
    pass: allNegative && top.length === CARDS.length && r.picked !== null &&
      r.alternatives.length >= 2 && probsOk,
    detail: `총점 ${wrecked.map((c) => c.total).join(',')} (전부 음수=${allNegative}) → ` +
      `줄에 남은 후보 ${top.length}곳, 추천 ${r.picked ? r.picked.id : '없음'}, 대안 ${r.alternatives.length}곳`,
  };
}

// ── 실행 ──────────────────────────────────────────────────

const CASES = [
  { id: 'AC-05', name: '점수 분해 합 = 총점 (±1), 항목 3개 이상', run: ac05 },
  { id: 'AC-06', name: '라벨은 실제 계산 항에서 생성 (항 끄면 라벨도 사라짐)', run: ac06 },
  { id: 'AC-10', name: '30회 반복 시 1순위 3종 이상, 최다 0.6 이하', run: ac10 },
  { id: 'AC-20', name: '후보 0개 → 완화 제안 + 대안 2곳, 편식은 완화 제외', run: ac20 },
  { id: 'AC-22', name: '감점만으로 후보가 사라지지 않는다', run: ac22 },
];

/**
 * 트랙 D 테스트를 전부 돌린다.
 * @returns {{id:string, name:string, pass:boolean, detail:string}[]}
 */
export function runPickTests() {
  return CASES.map(({ id, name, run }) => {
    try {
      const { pass, detail } = run();
      return { id, name, pass, detail };
    } catch (e) {
      return { id, name, pass: false, detail: `예외: ${e && e.message ? e.message : e}` };
    }
  });
}

/** 콘솔에서 pick/ 만 따로 돌려 볼 때 쓴다 */
export function logPickTests() {
  const results = runPickTests();
  for (const r of results) {
    console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.id}  ${r.name}`);
    console.log(`        ${r.detail}`);
  }
  const passed = results.filter((r) => r.pass).length;
  console.log(`pick/ ${passed}/${results.length} PASS`);
  return results;
}

export default runPickTests;
