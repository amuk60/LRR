import { loadProfile, resetAll, injectPersona } from '../restaurants/storage.js';
import { applyPreSignal, applyPostSignal, seedFromWorldcup, clamp } from './learning.js';

function assert(id, condition, detail) {
  return { id, pass: !!condition, detail };
}

export function runTests() {
  const results = [];

  // AC-11: 학습 0건 + 월드컵 미실시(콜드스타트)여도 예외 없이 1곳 이상 반환.
  // 실제 "1곳 이상 반환"은 score/pick 파이프라인(Track C·D, 아직 미구현) 몫이라 여기서는
  // taste가 보장해야 할 전제 — 콜드스타트 profile이 예외 없이 유효한 모양이고,
  // 미학습 카테고리 조회가 0으로 안전하게 떨어져(Taste=0) score.js가 Time+Diversity만으로
  // 점수를 낼 수 있는 상태임 — 을 검증한다. 파이프라인 연결 후 재확인 필요(Phase 4/6, F/D 몫).
  resetAll();
  {
    const cold = loadProfile();
    const isColdAndSafe =
      cold.worldcupDone === false &&
      Object.keys(cold.categoryWeights).length === 0 &&
      (cold.categoryWeights['존재하지않는카테고리'] ?? 0) === 0;
    results.push(assert(
      'AC-11',
      isColdAndSafe,
      `콜드스타트 profile: ${JSON.stringify(cold)} (전제만 검증, 실추천 0곳 방지는 파이프라인 연결 후 재확인)`
    ));
  }

  // AC-12: 월드컵 완료 시 최종 카테고리 Taste 가중치 0→양수.
  resetAll();
  {
    const before = loadProfile();
    const before한식 = before.categoryWeights['한식'] ?? 0;
    const after = seedFromWorldcup(before, ['한식', '중식']);
    results.push(assert(
      'AC-12',
      before한식 === 0 && after.categoryWeights['한식'] > 0 && after.worldcupDone === true,
      `한식 ${before한식} → ${after.categoryWeights['한식']}, worldcupDone=${after.worldcupDone}`
    ));
  }

  // AC-13: 월드컵 생략자가 서로 다른 카테고리 3개에 "안 당겨" 1회씩 누르면
  // 해당 3개 Taste 가중치가 0→음수여야 한다.
  resetAll();
  {
    const cats = ['한식', '중식', '일식'];
    let profile = loadProfile();
    const before = cats.map((c) => profile.categoryWeights[c] ?? 0);
    for (const c of cats) {
      profile = applyPreSignal(profile, 'not_today', { category: c, subCategory: '더미' }).profile;
    }
    const after = cats.map((c) => profile.categoryWeights[c] ?? 0);
    const allWentNegative = before.every((v) => v === 0) && after.every((v) => v < 0);
    results.push(assert(
      'AC-13',
      profile.worldcupDone === false && allWentNegative,
      `${cats.join(',')}: ${before.join(',')} → ${after.join(',')}`
    ));
  }

  // AC-14: 특정 가게 🤮 1회 후 그 가게 가중치가 직전보다 낮아야 한다.
  // (실제 "총점" 하락은 score.js 몫 — 여기서는 taste가 만드는 storeWeights 하락을 검증한다.)
  resetAll();
  {
    const before = loadProfile();
    const beforeWeight = before.storeWeights['r001'] ?? 0;
    const after = applyPostSignal(before, 'r001', '한식', 'bad');
    results.push(assert(
      'AC-14',
      after.storeWeights['r001'] < beforeWeight,
      `r001: ${beforeWeight} → ${after.storeWeights['r001']}`
    ));
  }

  // AC-15: 같은 가게 🤮 3회 시 상위 5개에서 사라짐 — 실제로는 score/rank(Track C·D) 몫.
  // 여기서는 그 전제인 "3회 후 클램프 하한(-60)에 도달하고 더 내려가지 않음"을 검증한다.
  resetAll();
  {
    let profile = loadProfile();
    for (let i = 0; i < 3; i++) {
      profile = applyPostSignal(profile, 'r001', '한식', 'bad');
    }
    const afterThree = profile.storeWeights['r001'];
    const oneMore = applyPostSignal(profile, 'r001', '한식', 'bad').storeWeights['r001'];
    results.push(assert(
      'AC-15',
      afterThree === -60 && oneMore === -60,
      `🤮 3회 후 ${afterThree}, 4회 후에도 ${oneMore} (클램프 유지, top5 이탈은 파이프라인 연결 후 재확인)`
    ));
  }

  // AC-17: "안 당겨" 거부 직후 sessionEffects에 제외할 sub_category와 사유 1줄 이상이 담겨야 한다.
  resetAll();
  {
    const before = loadProfile();
    const { sessionEffects } = applyPreSignal(before, 'not_today', { category: '한식', subCategory: '국밥' });
    results.push(assert(
      'AC-17',
      sessionEffects.excludeSubCategory === '국밥' && typeof sessionEffects.message === 'string' && sessionEffects.message.length > 0,
      JSON.stringify(sessionEffects)
    ));
  }

  // AC-18: "너무 멀어" 거부 직후 최대 이동시간이 직전의 70%±1분이어야 한다.
  resetAll();
  {
    const before = loadProfile();
    const prevMax = 20;
    const { sessionEffects } = applyPreSignal(before, 'too_far', { maxMinutes: prevMax });
    const expected = prevMax * 0.7;
    const withinTolerance = Math.abs(sessionEffects.maxMinutes - expected) <= 1;
    results.push(assert(
      'AC-18',
      withinTolerance,
      `${prevMax}분 → ${sessionEffects.maxMinutes}분 (기대 ${expected}±1)`
    ));
  }

  // AC-19: 같은 가게 기준 "안 당겨" 1회 변화량 절댓값 < 🤮 1회 변화량 절댓값 (사전 < 사후).
  resetAll();
  {
    const before = loadProfile();
    const preResult = applyPreSignal(before, 'not_today', { category: '한식', subCategory: '국밥' });
    const preDelta = Math.abs((preResult.profile.categoryWeights['한식'] ?? 0) - (before.categoryWeights['한식'] ?? 0));

    const postProfile = applyPostSignal(before, 'r001', '한식', 'bad');
    const postStoreDelta = Math.abs((postProfile.storeWeights['r001'] ?? 0) - (before.storeWeights['r001'] ?? 0));

    results.push(assert(
      'AC-19',
      preDelta < postStoreDelta,
      `안 당겨 |Δ카테고리|=${preDelta} < 🤮 |Δ가게|=${postStoreDelta}`
    ));
  }

  // clamp 유틸 자체 검증 (범위 밖 입력도 항상 [-60, 60] 안으로 들어와야 한다).
  results.push(assert(
    'clamp-range',
    clamp(1000) === 60 && clamp(-1000) === -60 && clamp(0) === 0,
    `clamp(1000)=${clamp(1000)}, clamp(-1000)=${clamp(-1000)}, clamp(0)=${clamp(0)}`
  ));

  // 9장 픽스처 조건: 20회 페르소나에 🤮 최소 5건 (restaurants/storage.js의 injectPersona가
  // 만드는 부정 반응 비율을 taste 관점에서 재확인 — storeWeights가 음수인 항목 수로 근사).
  {
    injectPersona(20);
    const persona = loadProfile();
    const badCount = Object.values(persona.storeWeights).filter((w) => w < 0).length;
    results.push(assert(
      'fixture-20-persona-bad5',
      badCount >= 5,
      `20회 페르소나 중 부정 가중치 가게 수: ${badCount} (조건: 5건 이상, 미충족 시 FAIL)`
    ));
    resetAll();
  }

  return results;
}
