// shared/source.js — 추천이 무엇을 후보로 쓰는지 한 곳에서 정한다 (트랙 F · 통합자)
//
// 지금까지는 화면과 pipeline 이 restaurants/data.js 의 48곳을 직접 불렀다.
// 카카오 실시간 검색을 붙이면서 "후보 목록"이 두 갈래(목데이터 / 실제 가게)가 됐으므로,
// 갈림길을 여기 하나로 모은다. 화면·pipeline 은 getCandidates() 만 부른다.
//
// **AC-26 을 지키는 자리이기도 하다.** 실시간 후보는 위치를 받는 순간 1번만 채워 넣고,
// recommend() 는 여기 담긴 배열을 동기로 읽는다 — 추천 1회당 외부 API 호출은 0회다.
//
// 자동 테스트(shared/tests.js 및 각 폴더 tests.js)는 getAllRestaurants() 를 직접
// 인자로 넘기므로 이 override 에 영향받지 않는다. 27개 AC 는 항상 목데이터로 검증된다.

import { getAllRestaurants } from '../restaurants/data.js';

const MOCK_LABEL = '목데이터 48곳';

let live = null;        // 카카오에서 받아 온 Restaurant 호환 배열. null 이면 목데이터.
let label = MOCK_LABEL;

/** 지금 추천이 쓸 후보 목록. 실시간 후보가 없으면 목데이터 48곳. */
export function getCandidates() {
  return live ?? getAllRestaurants();
}

/** 화면에 그대로 띄우는 한 줄 ("카카오 실시간 32곳" / "목데이터 48곳"). */
export function candidateSourceLabel() {
  return label;
}

/** 실시간 후보인지. S1·S2 가 배지를 띄울 때 쓴다. */
export function isLive() {
  return live !== null;
}

/**
 * 실시간 후보로 갈아끼운다.
 *
 * 빈 배열은 **받지 않는다.** 후보 0곳으로 갈아끼우면 하드필터가 아니라 공급원 때문에
 * 추천이 죽는데, 그건 AC-20(후보 0곳 → 완화 제안)이 말하는 상황이 아니다.
 * 검색 결과가 0건이면 목데이터로 남는 게 맞다.
 *
 * @returns {boolean} 실제로 갈아끼웠는지
 */
export function setLiveCandidates(list, sourceName = '카카오 실시간') {
  if (!Array.isArray(list) || list.length === 0) return false;
  live = list;
  label = `${sourceName} ${list.length}곳`;
  return true;
}

/** 목데이터로 되돌린다. */
export function clearLiveCandidates() {
  live = null;
  label = MOCK_LABEL;
  tagState = { done: false, tagged: 0, reason: null };
}

// ── 태그 (shared/tagging.js 가 채운다) ────────────────────
//
// 카카오 결과에는 tags 가 없다. score/ 의 숙취 배수가 `해장`·`기름진` 만 보므로
// 태그가 비면 숙취 토글이 실시간 후보에서 아무 일도 하지 않는다. 그래서 따로 채운다.
// 목데이터는 손으로 붙인 태그가 이미 있어서 건드리지 않는다.

let tagState = { done: false, tagged: 0, reason: null };

/**
 * 받아 온 태그를 실시간 후보에 박는다.
 *
 * 새 배열로 갈아끼우지 않고 **객체를 제자리에서 고친다** — 화면이 들고 있는
 * picked/alternatives 가 같은 객체를 참조하고 있어서, 배열을 바꾸면 이미 뜬 카드의
 * 태그만 옛것으로 남는다.
 *
 * @param {Record<string, string[]>} tagsById
 * @returns {number} 태그가 실제로 붙은 곳 수
 */
export function applyTags(tagsById) {
  if (!live || !tagsById) return 0;

  let count = 0;
  for (const place of live) {
    const tags = tagsById[place.id];
    if (Array.isArray(tags) && tags.length > 0) {
      place.tags = tags;
      count += 1;
    }
  }
  return count;
}

/** 태깅이 끝났는지·몇 곳에 붙었는지·왜 실패했는지. 화면이 문구를 만들 때 쓴다. */
export function setTagState(next) {
  tagState = { ...tagState, ...next };
}

export function getTagState() {
  return tagState;
}
