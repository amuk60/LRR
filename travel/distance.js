// travel/distance.js — haversine 거리 + 이동시간 추정식 (트랙 B)
// 계수표는 OWNERS.md/travel/CLAUDE.md 고정값. 임의로 바꾸지 않는다(캘리브레이션은 Phase 7에서 λ만 보정).

const EARTH_RADIUS_KM = 6371;

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export const TRANSPORT_PARAMS = {
  walk: { lambda: 1.25, speedKmh: 4.5, fixedAddMinutes: 0 },
  bike: { lambda: 1.3, speedKmh: 15, fixedAddMinutes: 1 },
  car: { lambda: 1.4, speedKmh: 22, fixedAddMinutes: 5 },
};

export function estimateMinutes(distanceKm, transport) {
  const params = TRANSPORT_PARAMS[transport];
  if (!params) throw new Error(`알 수 없는 이동수단: ${transport}`);
  const baseMinutes = (distanceKm / params.speedKmh) * 60;
  return baseMinutes * params.lambda + params.fixedAddMinutes;
}
