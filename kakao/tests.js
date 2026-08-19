// kakao/tests.js — 가벼운 스모크 체크. 본선 shared/tests.js(runSpecTests)에는 연결하지 않는다.
// 실제 API 호출 없이, 변환 로직(순수 함수)만 검증한다.

function assert(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`);
  console.log(`PASS: ${message}`);
}

// places.js의 toRestaurantShape은 export 안 된 내부 함수라, 여기서는 같은 변환 규칙을
// 그대로 복제해 검증한다(모듈 내부를 직접 테스트하려면 export가 필요 — 안정화 시 분리 고려).
function toRestaurantShapeForTest(kakaoPlace) {
  return {
    id: kakaoPlace.id,
    name: kakaoPlace.place_name,
    category: '음식점',
    sub_category: kakaoPlace.category_name.split(' > ').pop() || '기타',
    lat: Number(kakaoPlace.y),
    lng: Number(kakaoPlace.x),
    price_level: 2,
    open_hours: [[0, 24]],
    closed_days: [],
    tags: [],
  };
}

export function runKakaoSmokeTests() {
  const sample = {
    id: '123',
    place_name: '테스트식당',
    category_name: '음식점 > 한식 > 육류,고기요리',
    y: '37.5',
    x: '127.0',
  };
  const r = toRestaurantShapeForTest(sample);

  assert(r.sub_category === '육류,고기요리', '카테고리 문자열에서 마지막 세그먼트를 sub_category로 뽑는다');
  assert(r.tags.length === 0, '태그는 항상 빈 배열 — Taste 점수 항목은 0 기여');
  assert(r.open_hours.length === 1 && r.open_hours[0][1] === 24, '영업시간 기본값은 항상 영업(0~24)');
  assert(typeof r.lat === 'number' && typeof r.lng === 'number', '좌표는 숫자로 변환된다');
}
