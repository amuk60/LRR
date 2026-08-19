// travel/filters.js — 하드필터 파이프라인 (트랙 B)
// 하드필터는 후보를 "제거"만 한다. 점수는 절대 여기서 매기지 않는다(AC-16/22).
// 제거 사유는 5개뿐: 편식 / 영업시간 밖 / 최대 이동시간 초과 / 세션 거부 / 도전 모드 최근 7일 방문.

import { haversineKm, estimateMinutes } from './distance.js';

function isClosedNow(restaurant, ctx) {
  if (restaurant.closed_days.includes(ctx.nowDay)) return true;
  const openNow = restaurant.open_hours.some(
    ([start, end]) => ctx.nowHour >= start && ctx.nowHour < end
  );
  return !openNow;
}

export function hardFilter(candidates, ctx) {
  return candidates
    // 사유 1: 편식 — 어떤 완화로도 풀리지 않는다(AC-16, AC-20)
    .filter((r) => !ctx.dislikedSubCategories.includes(r.sub_category))
    // 사유 2: 영업시간 밖 (open_hours + closed_days 둘 다 봐야 AC-03 통과) + 세션 중 [닫혀있어요]
    .filter((r) => !isClosedNow(r, ctx) && !ctx.closedTodayIds.includes(r.id))
    // 사유 4: 세션 거부(카테고리/서브카테고리)
    .filter((r) => !ctx.sessionRejectedCategories.includes(r.category))
    .filter((r) => !ctx.sessionRejectedSubCategories.includes(r.sub_category))
    // 사유 5: 도전 모드에서 최근 7일 방문 제외
    .filter((r) => !(ctx.mode === 'challenge' && ctx.recentVisitStoreIds7d.includes(r.id)))
    // 이동시간 추정치를 붙인다 — 뒷 단계가 다시 계산하지 않도록
    .map((r) => ({
      ...r,
      estimated_minutes: estimateMinutes(
        haversineKm(ctx.userLat, ctx.userLng, r.lat, r.lng),
        ctx.transport
      ),
    }))
    // 사유 3: 최대 이동시간 초과
    .filter((r) => r.estimated_minutes <= ctx.maxMinutes);
}
