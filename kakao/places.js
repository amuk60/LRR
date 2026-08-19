// kakao/places.js — 카카오맵 JS SDK로 주변 음식점 검색 → restaurants/data.js 계약 호환 변환
// 본선 파이프라인 미연결 실험. restaurants/, travel/ 파일은 읽지도 고치지도 않는다.
// window.kakao.maps.services 는 index.html(또는 demo.html)에서 SDK 스크립트 태그로 미리 로드되어 있어야 한다.

const FOOD_CATEGORY_CODE = 'FD6'; // 카카오 로컬 카테고리 코드: 음식점

const MAX_PAGES = 3; // 카카오 categorySearch 상한. 페이지당 15곳 → 최대 45곳

// 카카오 category_name 2번째 깊이 → 이 앱의 카테고리 이름.
// 전부 '음식점' 으로 두면 categoryWeights 학습과 월드컵 시드가 아무 후보에도 안 걸린다
// (시드가 심는 이름은 '한식'·'중식' 이지 '음식점' 이 아니다). 그래서 여기서 갈라 준다.
const CATEGORY_MAP = {
  '한식': '한식',
  '중식': '중식',
  '일식': '일식',
  '양식': '양식',
  '분식': '분식',
  '아시아음식': '아시안',
  '치킨': '치킨·버거',
  '패스트푸드': '치킨·버거',
  '카페': '카페·디저트',
  '제과,베이커리': '카페·디저트',
};

function toRestaurantShape(kakaoPlace) {
  const depths = (kakaoPlace.category_name || '').split(' > ');

  return {
    id: kakaoPlace.id,
    name: kakaoPlace.place_name,
    category: CATEGORY_MAP[depths[1]] ?? '기타',
    sub_category: depths[depths.length - 1] || '기타',
    lat: Number(kakaoPlace.y),
    lng: Number(kakaoPlace.x),
    price_level: 2, // 카카오 API가 안 줌 — 실사용 전환 시 사람이 채운다
    open_hours: [[0, 24]], // 카카오 API가 안 줌 — "항상 영업"으로 안전 처리
    closed_days: [],
    tags: [], // 해장/기름진 태그 없음 — score.js의 Taste 항목은 0 기여
    address: kakaoPlace.address_name,
    phone: kakaoPlace.phone,
  };
}

/**
 * 주변 음식점 검색.
 * @param {number} lat
 * @param {number} lng
 * @param {number} radiusM 검색 반경(미터), 최대 20000
 * @returns {Promise<object[]>} Restaurant 호환 객체 배열
 */
export function searchNearbyRestaurants(lat, lng, radiusM) {
  return new Promise((resolve, reject) => {
    if (!window.kakao?.maps?.services) {
      reject(new Error('카카오맵 SDK가 로드되지 않았습니다. index.html의 script 태그와 도메인 등록을 확인하세요.'));
      return;
    }
    const places = new window.kakao.maps.services.Places();
    const center = new window.kakao.maps.LatLng(lat, lng);

    // 한 페이지는 15곳뿐이다. 하드필터(영업시간·이동시간·거부)를 통과하고 나면
    // top-5 + 대안 2곳을 채우지 못하는 일이 흔해서, 상한(3페이지)까지 이어 받는다.
    const collected = [];

    const onDone = (results, status, pagination) => {
      if (status === window.kakao.maps.services.Status.ZERO_RESULT) {
        resolve(collected.map(toRestaurantShape));
        return;
      }
      if (status !== window.kakao.maps.services.Status.OK) {
        reject(new Error(`카카오 장소 검색 실패: ${status}`));
        return;
      }

      collected.push(...results);

      if (pagination?.hasNextPage && pagination.current < MAX_PAGES) {
        pagination.nextPage(); // 같은 콜백으로 다시 들어온다
        return;
      }
      resolve(collected.map(toRestaurantShape));
    };

    places.categorySearch(FOOD_CATEGORY_CODE, onDone, {
      location: center,
      radius: radiusM,
      sort: window.kakao.maps.services.SortBy.DISTANCE,
    });
  });
}
