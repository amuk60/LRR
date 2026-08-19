// shared/kakao-source.js — kakao/ 실험을 본선 후보 공급원에 붙이는 어댑터 (트랙 F · 통합자)
//
// kakao/places.js 는 "검색해서 Restaurant 모양으로 바꾸기"만 안다. 여기서 그 앞뒤를 맡는다:
//   ① SDK 스크립트를 딱 한 번 심고 kakao.maps.load() 를 기다린다
//   ② 이동수단·최대 이동시간으로 검색 반경을 정한다
//   ③ 받은 목록을 shared/source.js 에 넣는다
//
// **절대 throw 하지 않는다.** 키 파일이 없든(팀원이 clone 만 한 상태) 도메인 등록이
// 안 됐든 결과가 0건이든, 항상 {ok, reason} 으로 resolve 해서 목데이터로 계속 간다.
// 위치 권한과 같은 원칙이다(AC-23) — 실시간 데이터는 있으면 좋은 것이지, 없으면
// 앱이 멈출 이유가 아니다. 그래서 config.local.js 도 **동적** import 로 읽는다.
// 정적 import 면 키 파일 하나가 없다는 이유로 앱 첫 화면이 통째로 안 뜬다
// (config.local.js 는 .gitignore 되어 있어 저장소에는 실제로 없다).

import { TRANSPORT_PARAMS } from '../travel/distance.js';
import { setLiveCandidates, applyTags, setTagState, getCandidates } from './source.js';
import { fetchTags } from './tagging.js';

const SDK_URL = (key) =>
  `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${key}&libraries=services&autoload=false`;

const SDK_TIMEOUT_MS = 8000;
const KAKAO_MAX_RADIUS_M = 20000;   // 카카오 categorySearch 상한
const MIN_RADIUS_M = 500;           // 도보 5분이면 반경이 300m 밑으로 떨어져 후보가 너무 적다

let sdkPromise = null;   // 한 번 심은 스크립트를 재사용한다

/**
 * 카카오맵 SDK 를 로드한다. 실패는 예외가 아니라 {ok:false, reason} 이다.
 * @returns {Promise<{ok:boolean, reason?:string}>}
 */
function loadSdk() {
  if (sdkPromise) return sdkPromise;

  sdkPromise = (async () => {
    if (window.kakao?.maps?.services) return { ok: true };

    let key;
    try {
      ({ KAKAO_JS_KEY: key } = await import('../kakao/config.local.js'));
    } catch {
      return { ok: false, reason: '카카오 키가 없어요 (kakao/config.local.js)' };
    }
    if (!key || key.startsWith('YOUR_')) {
      return { ok: false, reason: '카카오 키가 비어 있어요 (kakao/config.local.js)' };
    }

    return new Promise((resolve) => {
      let settled = false;
      const done = (result) => { if (!settled) { settled = true; resolve(result); } };

      // onerror 가 안 오는 경우(네트워크가 조용히 멈춤)가 있어서 직접 끊는다.
      setTimeout(() => done({ ok: false, reason: '카카오 SDK 응답이 없어요' }), SDK_TIMEOUT_MS);

      const script = document.createElement('script');
      script.src = SDK_URL(key);
      script.onload = () => {
        try {
          window.kakao.maps.load(() => done({ ok: true }));
        } catch {
          done({ ok: false, reason: '카카오 SDK 초기화 실패' });
        }
      };
      script.onerror = () => done({
        ok: false,
        reason: '카카오 SDK 로드 실패 — 키·도메인 등록을 확인하세요',
      });
      document.head.appendChild(script);
    });
  })();

  // 실패했으면 다음 시도에서 다시 해 볼 수 있게 캐시를 비운다.
  // (성공은 캐시로 남긴다 — 스크립트를 두 번 심을 이유가 없다)
  sdkPromise = sdkPromise.then((result) => {
    if (!result.ok) sdkPromise = null;
    return result;
  });

  return sdkPromise;
}

/**
 * 최대 이동시간 안에 닿을 수 있는 거리를 반경으로 쓴다.
 *
 * travel/distance.js 의 estimateMinutes 를 거꾸로 푼 것이다:
 *   minutes = (km / speed) * 60 * lambda + fixedAdd
 * 하드필터가 어차피 이동시간으로 다시 자르므로, 반경은 "그보다 넉넉하게"면 된다.
 */
export function radiusForContext(transport, maxMinutes) {
  const params = TRANSPORT_PARAMS[transport] ?? TRANSPORT_PARAMS.walk;
  const movingMinutes = Math.max(0, maxMinutes - params.fixedAddMinutes);
  const km = (movingMinutes / params.lambda) * (params.speedKmh / 60);
  return Math.min(KAKAO_MAX_RADIUS_M, Math.max(MIN_RADIUS_M, Math.round(km * 1000)));
}

/**
 * 좌표 주변 실제 음식점을 받아 와 후보 공급원을 갈아끼운다.
 *
 * 추천할 때마다 부르지 않는다 — **위치가 바뀔 때만** 부른다.
 * 그래야 "추천 1회당 외부 API 호출 0회"(AC-26)가 유지된다.
 *
 * @returns {Promise<{ok:boolean, count?:number, reason?:string}>} throw 하지 않는다
 */
export async function loadNearbyCandidates({ lat, lng, transport = 'walk', maxMinutes = 10 }) {
  const sdk = await loadSdk();
  if (!sdk.ok) return { ok: false, reason: sdk.reason };

  try {
    const { searchNearbyRestaurants } = await import('../kakao/places.js');
    const places = await searchNearbyRestaurants(lat, lng, radiusForContext(transport, maxMinutes));

    if (!setLiveCandidates(places)) {
      return { ok: false, reason: '주변에서 음식점을 못 찾았어요' };
    }
    return { ok: true, count: places.length };
  } catch (error) {
    return { ok: false, reason: error?.message || '카카오 검색 실패' };
  }
}

/**
 * 지금 후보에 태그를 붙인다 (해장·기름진).
 *
 * **검색과 분리해 둔 이유:** 45곳 태깅이 9초쯤 걸린다. 검색은 4초면 끝나므로,
 * 후보 목록은 먼저 화면에 내주고 태그는 뒤이어 채우는 게 낫다. 다만 태그가 붙기
 * 전에 추천하면 숙취 배수가 아무 일도 안 하므로, 부르는 쪽에서 끝날 때까지
 * 기다릴지(첫 추천의 정확도) 안 기다릴지(체감 속도) 고른다.
 *
 * 목데이터 48곳은 shared/tagging.js 가 알아서 제외한다 — 비용을 아끼는 지점이다.
 *
 * @returns {Promise<{ok:boolean, tagged?:number, asked?:number, reason?:string}>} throw 하지 않는다
 */
export async function tagCurrentCandidates() {
  const result = await fetchTags(getCandidates());

  if (!result.ok) {
    setTagState({ done: true, tagged: 0, reason: result.reason });
    return { ok: false, reason: result.reason };
  }

  const tagged = applyTags(result.tags);
  setTagState({ done: true, tagged, reason: null });
  return { ok: true, tagged, asked: result.asked };
}
