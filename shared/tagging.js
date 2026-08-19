// shared/tagging.js — 태그 없는 후보에만 OpenAI 태그를 붙인다 (트랙 F · 통합자)
//
// **왜 필요한가.** 카카오 검색 결과에는 `tags: []` 가 온다(카카오가 안 주니까).
// 그런데 score/ 의 숙취 배수는 `해장`·`기름진` 태그만 본다 — 태그가 없으면 숙취
// 토글이 실시간 후보에서 아무 일도 하지 않는다. 그래서 여기서 채운다.
//
// **비용 규칙: 목데이터 48곳은 절대 보내지 않는다.** 그쪽은 사람이 손으로 붙인
// 태그가 이미 있어서 물어볼 이유가 없다. 보내는 건 "DB 에 없는 가게"뿐이다.
//
// **AC-26 을 지키는 방식.** 태깅은 후보를 받아 오는 순간에 1회 돈다.
// recommend() 는 이미 태그가 박힌 배열을 동기로 읽으므로 추천 1회당 외부 호출은 0회다.
//
// **절대 throw 하지 않는다.** 키가 없든(서버가 503) 서버가 구식 http.server 든
// OpenAI 가 실패하든 {ok:false, reason} 으로 돌려주고, 태그 없이 그대로 간다.

import { getAllRestaurants } from '../restaurants/data.js';

const TAG_ENDPOINT = '/api/tag';
const TIMEOUT_MS = 45000;   // 45곳 실측 9초대. 느린 회선까지 감안해 넉넉히 준다.

/** 목데이터 48곳의 id. 이 안에 있으면 "DB 에 있는 것"이라 OpenAI 에 안 묻는다. */
let mockIds = null;

function isInDatabase(place) {
  if (!mockIds) mockIds = new Set(getAllRestaurants().map((r) => r.id));
  return mockIds.has(place.id);
}

/**
 * 태그를 물어봐야 하는 후보만 고른다.
 *
 * 거르는 기준 둘:
 *   · DB(목데이터)에 있는 것 → 손으로 붙인 태그가 이미 있다. 비용 낭비다.
 *   · 이미 태그가 있는 것 → 두 번 물어볼 이유가 없다(같은 세션에서 재검색했을 때).
 */
export function needsTagging(candidates) {
  return candidates.filter((place) => !isInDatabase(place) && !(place.tags?.length > 0));
}

/**
 * OpenAI 로 태그를 받아 온다.
 *
 * @param {object[]} candidates 후보 목록 (여기서 걸러서 필요한 것만 보낸다)
 * @returns {Promise<{ok:boolean, tags?:Record<string,string[]>, asked?:number, reason?:string}>}
 *          throw 하지 않는다
 */
export async function fetchTags(candidates) {
  const targets = needsTagging(candidates);
  if (targets.length === 0) return { ok: true, tags: {}, asked: 0 };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(TAG_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        places: targets.map(({ id, name, category, sub_category }) => ({
          id, name, category, sub_category,
        })),
      }),
    });

    if (!response.ok) {
      // 서버가 구식 `python -m http.server` 면 POST 에 501 이 온다 — 흔한 실수라 따로 짚어 준다.
      const reason = response.status === 501
        ? 'serve.py 로 실행해야 태그가 붙어요 (python -m http.server 는 태깅을 못 해요)'
        : await describeError(response);
      return { ok: false, reason };
    }

    const { tags } = await response.json();
    return { ok: true, tags: tags ?? {}, asked: targets.length };
  } catch (error) {
    if (error.name === 'AbortError') return { ok: false, reason: '태그 요청이 너무 오래 걸려요' };
    return { ok: false, reason: error?.message || '태그 요청 실패' };
  } finally {
    clearTimeout(timer);
  }
}

async function describeError(response) {
  try {
    const { error } = await response.json();
    return error || `태그 서버 오류 ${response.status}`;
  } catch {
    return `태그 서버 오류 ${response.status}`;
  }
}
