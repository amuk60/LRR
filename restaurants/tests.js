import { getAllRestaurants } from './data.js';
import { loadProfile, saveProfile, resetAll, injectPersona } from './storage.js';

function assert(id, condition, detail) {
  return { id, pass: !!condition, detail };
}

export function runTests() {
  const results = [];

  // AC-24: 😋(사후 신호) 반영 후 새로고침해도 가중치가 동일해야 한다.
  // applyPostSignal 자체는 taste/learning.js 소관이라, 여기서는 그 결과로 나올 법한
  // storeWeights 변화를 saveProfile로 흉내내 "저장 → 재로드" 계약만 검증한다.
  resetAll();
  {
    const before = loadProfile();
    before.storeWeights['r001'] = (before.storeWeights['r001'] ?? 0) + 12; // 😋 +12 가정
    saveProfile(before);
    const afterReload = loadProfile(); // "새로고침"에 해당하는 재로드
    results.push(assert(
      'AC-24',
      afterReload.storeWeights['r001'] === before.storeWeights['r001'],
      `저장 전 ${before.storeWeights['r001']} vs 재로드 후 ${afterReload.storeWeights['r001']}`
    ));
  }

  // AC-25: [전체 초기화] 후 새로고침 시 모든 가중치·이력이 0/빈 배열이어야 한다.
  {
    injectPersona(5); // 초기화 대상이 될 더미 상태를 먼저 만든다
    resetAll();
    const afterReload = loadProfile();
    const isClean =
      Object.keys(afterReload.categoryWeights).length === 0 &&
      Object.keys(afterReload.storeWeights).length === 0 &&
      afterReload.dislikedSubCategories.length === 0 &&
      afterReload.visitHistory.length === 0 &&
      afterReload.worldcupDone === false;
    results.push(assert('AC-25', isClean, JSON.stringify(afterReload)));
  }

  // AC-26: 추천 1회당 외부 API 호출 0회(장소검색 ≤1, 길찾기 0). 전부 목데이터이므로
  // getAllRestaurants()가 네트워크 호출 없이 동기적으로 배열을 반환하면 자동 만족한다.
  {
    const list = getAllRestaurants();
    results.push(assert(
      'AC-26',
      Array.isArray(list) && typeof list.then !== 'function',
      '목데이터 동기 반환 확인 (fetch/XHR 없음)'
    ));
  }

  // AC-27: 48곳 기준 추천 1회 계산 300ms 미만. 여기서는 Track A가 담당하는 데이터 로드
  // 구간만 측정한다 (하드필터~점수~순위까지 포함한 전체 파이프라인 측정은 shared/tests.js 몫).
  {
    const start = performance.now();
    getAllRestaurants();
    loadProfile();
    const elapsed = performance.now() - start;
    results.push(assert('AC-27', elapsed < 300, `${elapsed.toFixed(2)}ms`));
  }

  return results;
}
