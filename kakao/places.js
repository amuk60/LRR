// kakao/places.js — 카카오맵 JS SDK로 주변 음식점 검색 → restaurants/data.js 계약 호환 변환
// 본선 파이프라인 미연결 실험. restaurants/, travel/ 파일은 읽지도 고치지도 않는다.
// window.kakao.maps.services 는 index.html(또는 demo.html)에서 SDK 스크립트 태그로 미리 로드되어 있어야 한다.

const FOOD_CATEGORY_CODE = 'FD6'; // 카카오 로컬 카테고리 코드: 음식점

function toRestaurantShape(kakaoPlace) {
  return {
    id: kakaoPlace.id,
    name: kakaoPlace.place_name,
    category: '음식점',
    sub_category: kakaoPlace.category_name.split(' > ').pop() || '기타',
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
    places.categorySearch(
      FOOD_CATEGORY_CODE,
      (results, status) => {
        if (status === window.kakao.maps.services.Status.OK) {
          resolve(results.map(toRestaurantShape));
        } else if (status === window.kakao.maps.services.Status.ZERO_RESULT) {
          resolve([]);
        } else {
          reject(new Error(`카카오 장소 검색 실패: ${status}`));
        }
      },
      { location: center, radius: radiusM, sort: window.kakao.maps.services.SortBy.DISTANCE }
    );
  });
}
