// shared/tests.js — 27개 수용기준 집계 (트랙 F · 통합자)
//
// **이 파일은 집계가 본업이다.** 각 AC 는 그 로직을 만든 폴더의 tests.js 에 있고,
// 여기서 직접 쓰는 것은 F 몫인 AC-16 · AC-21 · AC-23 셋과 골든케이스뿐이다.
// 남의 AC 를 여기로 옮기면, 로직을 고친 사람이 자기 테스트를 못 보고 지나친다.
//
// 콘솔에서:  runSpecTests()      → 27개 PASS/FAIL
//            runGoldenCases()    → 골든케이스 6개 대조표

import { getAllRestaurants } from '../restaurants/data.js';
import { loadProfile, saveProfile, resetAll, injectPersona } from '../restaurants/storage.js';
import { hardFilter } from '../travel/filters.js';
import { scoreCandidate } from '../score/score.js';
import { suggestRelaxation } from '../pick/rank.js';
import { applyPreSignal } from '../taste/learning.js';
import { buildContext, recommend, requestBrowserLocation } from './pipeline.js';

import { runTests as runRestaurantTests } from '../restaurants/tests.js';
import { runTravelTests } from '../travel/tests.js';
import { runScoreTests } from '../score/tests.js';
import { runPickTests } from '../pick/tests.js';
import { runTests as runTasteTests } from '../taste/tests.js';

const TOTAL_AC = 27;

// 시연 시점을 고정한다. 실제 시계로 돌리면 밤에 테스트하는 사람은 영업시간 필터에
// 전부 걸려서 "내 잘못이 아닌 FAIL" 을 본다. SPEC 7장이 12:55 고정을 전제로 한다.
const FIXED_NOW = new Date(2026, 7, 20, 12, 55);   // 2026-08-20(목) 12:55

/** 테스트용 기본 ctx. 위치는 목데이터 중심. */
function testContext(overrides = {}) {
  const { state = {}, profile = loadProfile(), session = {}, ...rest } = overrides;
  return buildContext({
    state: { mode: 'hungry', hangover: false, transport: 'walk', maxMinutes: 15, ...state },
    profile,
    session: {
      rejectedCategories: [], rejectedSubCategories: [],
      closedTodayIds: [], maxMinutesOverride: null, ...session,
    },
    now: FIXED_NOW,
    ...rest,
  });
}

// ── 9장 픽스처 조건 ───────────────────────────────────────
// 조건이 안 맞으면 그 뒤 AC 들은 "통과했다"가 아니라 "검증할 재료가 없었다"가 된다.
// 그래서 SKIP 이 아니라 FAIL 로 떨어뜨린다.

function checkFixtures() {
  const all = getAllRestaurants();
  const survivors = hardFilter(all, testContext({ state: { maxMinutes: 15 } }));

  injectPersona(20);
  const persona = loadProfile();
  const disliked = Object.values(persona.storeWeights).filter((w) => w < 0).length;
  resetAll();

  const rows = [
    ['식당 48곳', all.length === 48, `${all.length}곳`],
    ['양고기 2곳 이상', all.filter((r) => r.sub_category === '양고기').length >= 2,
      `${all.filter((r) => r.sub_category === '양고기').length}곳`],
    ['해장 태그 3곳 이상', all.filter((r) => r.tags.includes('해장')).length >= 3,
      `${all.filter((r) => r.tags.includes('해장')).length}곳`],
    ['기름진 태그 3곳 이상', all.filter((r) => r.tags.includes('기름진')).length >= 3,
      `${all.filter((r) => r.tags.includes('기름진')).length}곳`],
    ['하드필터 통과 5곳 이상', survivors.length >= 5, `${survivors.length}곳`],
    ['거부 카테고리 목데이터 2곳 이상', new Set(all.map((r) => r.category)).size >= 2,
      `카테고리 ${new Set(all.map((r) => r.category)).size}종`],
    ['페르소나 20회에 부정 반응 5건 이상', disliked >= 5, `${disliked}곳`],
  ];

  return rows.map(([name, pass, detail]) => ({ id: 'FIXTURE', name, pass, detail }));
}

// ── F 가 직접 쓰는 AC 셋 ──────────────────────────────────

/** AC-16 — 편식은 어떤 완화 단계로도 풀리지 않는다. 완화는 pipeline 이 하므로 여기서 본다. */
function acDietNeverRelaxed() {
  const base = testContext({
    profile: { ...loadProfile(), dislikedSubCategories: ['양고기'] },
    state: { maxMinutes: 5 },                    // 일부러 좁혀서 완화가 실제로 돌게 한다
    session: { rejectedCategories: ['한식'] },
  });

  const steps = suggestRelaxation(base);
  const leaked = steps.filter((s) => !(s.newCtx.dislikedSubCategories ?? []).includes('양고기'));

  const result = recommend(getAllRestaurants(), base, 'ac16');
  const servedLamb = [result.picked, ...result.alternatives]
    .filter(Boolean).filter((r) => r.sub_category === '양고기');

  return {
    id: 'AC-16',
    name: '편식은 어떤 완화로도 풀리지 않는다',
    pass: leaked.length === 0 && servedLamb.length === 0,
    detail: `완화 ${steps.length}단계 중 편식 해제 ${leaked.length}건 · 결과에 양고기 ${servedLamb.length}곳`,
  };
}

/** AC-21 — [닫혀있어요] 누른 곳은 이번 세션에 다시 안 나온다. */
function acClosedNeverReturns() {
  const first = recommend(getAllRestaurants(), testContext(), 'ac21#0');
  if (!first.picked) {
    return { id: 'AC-21', name: '[닫혀있어요] 후 세션 내 0회 등장', pass: false, detail: '첫 추천이 0곳' };
  }

  const closedId = first.picked.id;
  const ctx = testContext({ session: { closedTodayIds: [closedId] } });

  let seen = 0;
  for (let i = 0; i < 30; i += 1) {
    const again = recommend(getAllRestaurants(), ctx, `ac21#${i}`);
    if (again.picked?.id === closedId) seen += 1;
    if (again.alternatives.some((a) => a.id === closedId)) seen += 1;
  }

  return {
    id: 'AC-21',
    name: '[닫혀있어요] 후 세션 내 0회 등장',
    pass: seen === 0,
    detail: `${first.picked.name} 제외 후 재추천 30회 · 등장 ${seen}회`,
  };
}

/**
 * AC-23 — 위치 권한이 거부돼도 크래시 없이 기본 위치로 계속 간다.
 *
 * navigator.geolocation 을 "무조건 거부하는" 것으로 잠깐 바꿔치기해서 **진짜 함수**를 부른다.
 * 흉내낸 핸들러를 검사하면 통과해도 아무것도 증명하지 못한다.
 */
async function acLocationDenied() {
  const problems = [];

  // 1) 위치 없이(= 거부 후 기본값) 추천이 그대로 되는가 — 사용자에게 보이는 성질
  try {
    const result = recommend(getAllRestaurants(), testContext({ location: null }), 'ac23');
    if (!result.picked) problems.push('기본 위치에서 추천 0곳');
  } catch (error) {
    problems.push(`기본 위치에서 예외: ${error.message}`);
  }

  // 2) 실제 requestBrowserLocation() 이 거부를 만나도 reject 하지 않는가
  const original = typeof navigator !== 'undefined'
    ? Object.getOwnPropertyDescriptor(navigator, 'geolocation')
    : undefined;
  try {
    const denying = {
      getCurrentPosition(_ok, fail) { fail({ code: 1, message: 'User denied Geolocation' }); },
    };
    if (typeof navigator === 'undefined') {
      globalThis.navigator = { geolocation: denying };
    } else {
      Object.defineProperty(navigator, 'geolocation', { value: denying, configurable: true });
    }

    const out = await requestBrowserLocation({ timeoutMs: 50 });
    if (out.ok !== false) problems.push('거부인데 ok=true');
    if (!out.reason) problems.push('거부 사유 문구가 없다');
  } catch (error) {
    problems.push(`거부에서 예외가 새어 나옴: ${error.message}`);
  } finally {
    if (original) Object.defineProperty(navigator, 'geolocation', original);
  }

  return {
    id: 'AC-23',
    name: '위치 권한 거부 시 크래시 없음',
    pass: problems.length === 0,
    detail: problems.length
      ? problems.join(' / ')
      : '기본 위치로 추천 정상 · requestBrowserLocation() 이 거부를 {ok:false} 로 흡수',
  };
}

// ── 집계 ──────────────────────────────────────────────────

/** 각 폴더 tests.js 의 반환 모양이 조금씩 다르다. AC-xx 행만 골라 하나로 편다. */
function collect(label, rows) {
  const list = Array.isArray(rows) ? rows : (rows?.results ?? []);
  return list
    .filter((r) => /^AC-\d+$/.test(r?.id ?? ''))
    .map((r) => ({ ...r, from: label }));
}

/**
 * 콘솔에서는 `runSpecTests()` 그대로 쓰면 된다 — 표는 끝나는 대로 찍힌다.
 *
 * A·E 테스트가 resetAll()·injectPersona() 로 저장소를 갈아엎는다. 그대로 두면
 * **발표 리허설 중에 검사 한 번 돌렸다가 학습이 통째로 날아간다.**
 * 그래서 시작할 때 프로필을 떠 놓고 끝나면(실패해도) 되돌린다.
 */
export async function runSpecTests({ quiet = false } = {}) {
  const backup = loadProfile();

  try {
    return await collectSpecResults(quiet);
  } finally {
    saveProfile(backup);
  }
}

async function collectSpecResults(quiet) {
  const fixtures = checkFixtures();

  const gathered = [
    ...collect('A restaurants', runRestaurantTests()),
    ...collect('B travel', runTravelTests()),
    ...collect('C score', runScoreTests()),
    ...collect('D pick', runPickTests()),
    ...collect('E taste', runTasteTests()),
    { ...acDietNeverRelaxed(), from: 'F shared' },
    { ...acClosedNeverReturns(), from: 'F shared' },
    { ...(await acLocationDenied()), from: 'F shared' },
  ];

  // AC-09 는 B·C 양쪽에 있다. 중복은 한 줄로 접되, 둘 중 하나라도 FAIL 이면 FAIL 이다.
  const byId = new Map();
  for (const row of gathered) {
    const prev = byId.get(row.id);
    if (!prev) byId.set(row.id, row);
    else byId.set(row.id, { ...prev, pass: prev.pass && row.pass, from: `${prev.from} + ${row.from}` });
  }

  const results = [...byId.values()].sort(
    (a, b) => Number(a.id.slice(3)) - Number(b.id.slice(3)),
  );

  const passed = results.filter((r) => r.pass).length;
  const fixturesOk = fixtures.every((f) => f.pass);
  const missing = Array.from({ length: TOTAL_AC }, (_, i) => i + 1)
    .filter((n) => !results.some((r) => Number(r.id.slice(3)) === n))
    .map((n) => `AC-${String(n).padStart(2, '0')}`);

  if (!quiet) {
    console.log('%c픽스처 조건 (9장)', 'font-weight:bold');
    console.table(fixtures.map(({ name, pass, detail }) => ({ 조건: name, 결과: pass ? 'OK' : 'FAIL', 값: detail })));

    console.log('%c수용 기준', 'font-weight:bold');
    console.table(results.map((r) => ({
      AC: r.id, 내용: r.name ?? '', 결과: r.pass ? 'PASS' : 'FAIL', 담당: r.from, 비고: r.detail ?? '',
    })));

    if (missing.length) console.warn(`아직 테스트가 없는 AC: ${missing.join(', ')}`);
    if (!fixturesOk) console.warn('픽스처 조건 미충족 — 아래 숫자는 신뢰할 수 없다');
    console.log(`${passed}/${TOTAL_AC} PASS${passed === TOTAL_AC && fixturesOk ? ' ✅' : ''}`);
  }

  return { passed, total: TOTAL_AC, results, fixtures, missing, fixturesOk };
}

// ── 골든 케이스 6개 (F16) ─────────────────────────────────
//
// 기대값을 가게 이름으로 박아 두면 목데이터가 한 줄만 바뀌어도 전부 깨진다.
// 그래서 **성질**로 적는다 — "무엇이 참이어야 하는가". 실제 결과는 표로 같이 찍어
// 발표 때 눈으로 대조한다.

const GOLDEN = [
  {
    name: '① 겁나배고픔 · 도보 · 10분',
    expect: '모든 후보가 10분 이내',
    run: () => {
      const ctx = testContext({ state: { mode: 'hungry', transport: 'walk', maxMinutes: 10 } });
      const r = recommend(getAllRestaurants(), ctx, 'g1');
      const over = r.top.filter((c) => c.estimated_minutes > 10);
      return { pass: r.picked != null && over.length === 0, actual: `${r.picked?.name} (${Math.round(r.picked?.estimated_minutes ?? 0)}분) · 초과 ${over.length}곳` };
    },
  },
  {
    name: '② 미식 · 자차 · 30분',
    expect: '겁나배고픔보다 상위5 평균 이동시간이 길다',
    run: () => {
      const mk = (mode) => {
        const ctx = testContext({ state: { mode, transport: 'car', maxMinutes: 30 } });
        const r = recommend(getAllRestaurants(), ctx, 'g2');
        return r.top.reduce((s, c) => s + c.estimated_minutes, 0) / (r.top.length || 1);
      };
      const hungry = mk('hungry'); const gourmet = mk('gourmet');
      return { pass: gourmet >= hungry, actual: `미식 ${gourmet.toFixed(1)}분 vs 겁나배고픔 ${hungry.toFixed(1)}분` };
    },
  },
  {
    name: '③ ② + 숙취 ON',
    expect: '해장 태그 가게의 점수가 오른다',
    run: () => {
      const base = { mode: 'gourmet', transport: 'car', maxMinutes: 30 };
      const hae = getAllRestaurants().find((r) => r.tags.includes('해장'));
      const off = scoreCandidate({ ...hae, estimated_minutes: 10 }, testContext({ state: { ...base, hangover: false } }));
      const on = scoreCandidate({ ...hae, estimated_minutes: 10 }, testContext({ state: { ...base, hangover: true } }));
      return { pass: on.total > off.total, actual: `${hae.name} ${off.total} → ${on.total}` };
    },
  },
  {
    name: '④ 도전 · 자차 · 30분',
    expect: '최근 7일 방문한 곳은 후보에서 빠진다',
    run: () => {
      const all = getAllRestaurants();
      const recent = all[0];
      const profile = {
        ...loadProfile(),
        visitHistory: [{ storeId: recent.id, category: recent.category, subCategory: recent.sub_category, ts: FIXED_NOW.getTime() - 86400000 }],
      };
      const ctx = testContext({ state: { mode: 'challenge', transport: 'car', maxMinutes: 30 }, profile });
      const survivors = hardFilter(all, ctx);
      return { pass: !survivors.some((c) => c.id === recent.id), actual: `${recent.name} 제외됨 · 남은 후보 ${survivors.length}곳` };
    },
  },
  {
    name: '⑤ 편식 = 해산물 · 미식',
    expect: '결과에 해산물이 0곳',
    run: () => {
      const all = getAllRestaurants();
      const subs = [...new Set(all.map((r) => r.sub_category))];
      const target = subs.find((x) => x.includes('회') || x.includes('해산') || x.includes('초밥')) ?? subs[0];
      const profile = { ...loadProfile(), dislikedSubCategories: [target] };
      const ctx = testContext({ state: { mode: 'gourmet', transport: 'car', maxMinutes: 30 }, profile });
      const r = recommend(all, ctx, 'g5');
      const leaked = [r.picked, ...r.alternatives].filter(Boolean).filter((c) => c.sub_category === target);
      return { pass: leaked.length === 0, actual: `편식='${target}' · 결과에 ${leaked.length}곳` };
    },
  },
  {
    name: '⑥ ⑤ 결과에 "너무 멀어" 거부',
    expect: '최대 이동시간이 70% 로 줄고, 편식은 그대로 막혀 있다',
    run: () => {
      const all = getAllRestaurants();
      const target = [...new Set(all.map((r) => r.sub_category))][0];
      const profile = { ...loadProfile(), dislikedSubCategories: [target] };
      const { sessionEffects } = applyPreSignal(profile, 'too_far', { maxMinutes: 30 });
      const ctx = testContext({
        state: { mode: 'gourmet', transport: 'car', maxMinutes: 30 },
        profile,
        session: { maxMinutesOverride: sessionEffects.maxMinutes },
      });
      const r = recommend(all, ctx, 'g6');
      const leaked = [r.picked, ...r.alternatives].filter(Boolean).filter((c) => c.sub_category === target);
      const shrunk = Math.abs(sessionEffects.maxMinutes - 21) <= 1;
      return { pass: shrunk && leaked.length === 0, actual: `30분 → ${sessionEffects.maxMinutes}분 · 편식 누출 ${leaked.length}곳` };
    },
  },
];

export function runGoldenCases({ quiet = false } = {}) {
  const backup = loadProfile();   // 골든케이스도 프로필을 읽고 쓴다. 끝나면 되돌린다.
  const rows = GOLDEN.map((c) => {
    try {
      const { pass, actual } = c.run();
      return { 케이스: c.name, 기대: c.expect, 실제: actual, 결과: pass ? 'PASS' : 'FAIL' };
    } catch (error) {
      return { 케이스: c.name, 기대: c.expect, 실제: `예외: ${error.message}`, 결과: 'FAIL' };
    }
  });

  saveProfile(backup);

  const passed = rows.filter((r) => r.결과 === 'PASS').length;
  if (!quiet) {
    console.log('%c골든 케이스 6개', 'font-weight:bold');
    console.table(rows);
    console.log(`${passed}/${GOLDEN.length} PASS`);
  }
  return { passed, total: GOLDEN.length, rows };
}
