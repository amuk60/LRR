import { getAllRestaurants } from './data.js';

/** @typedef {{categoryWeights:Record<string,number>, storeWeights:Record<string,number>,
 *  dislikedSubCategories:string[], visitHistory:{storeId:string,category:string,
 *  subCategory:string,ts:number}[], worldcupDone:boolean}} Profile */

const STORAGE_KEY = 'jeommechu:profile';

function clamp(w) {
  return Math.max(-60, Math.min(60, w));
}

function defaultProfile() {
  return {
    categoryWeights: {},
    storeWeights: {},
    dislikedSubCategories: [],
    visitHistory: [],
    worldcupDone: false,
  };
}

export function loadProfile() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return defaultProfile();
  try {
    const parsed = JSON.parse(raw);
    return {
      categoryWeights: parsed.categoryWeights ?? {},
      storeWeights: parsed.storeWeights ?? {},
      dislikedSubCategories: parsed.dislikedSubCategories ?? [],
      visitHistory: parsed.visitHistory ?? [],
      worldcupDone: parsed.worldcupDone ?? false,
    };
  } catch {
    return defaultProfile();
  }
}

export function saveProfile(profile) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
}

export function resetAll() {
  saveProfile(defaultProfile());
}

export function injectPersona(count /* 0|5|20 */) {
  if (!count) {
    resetAll();
    return;
  }
  const restaurants = getAllRestaurants();
  const profile = defaultProfile();
  const now = Date.now();
  for (let i = 0; i < count; i++) {
    const r = restaurants[i % restaurants.length];
    const isBad = i % 3 === 2; // 20회 기준 6건 부정 반응 → 픽스처 조건(🤮 5건 이상) 확보
    const storeDelta = isBad ? -20 : 12;
    const categoryDelta = isBad ? -5 : 4;
    profile.storeWeights[r.id] = clamp((profile.storeWeights[r.id] ?? 0) + storeDelta);
    profile.categoryWeights[r.category] = clamp((profile.categoryWeights[r.category] ?? 0) + categoryDelta);
    profile.visitHistory.push({
      storeId: r.id,
      category: r.category,
      subCategory: r.sub_category,
      ts: now - (count - i) * 60000,
    });
  }
  profile.worldcupDone = true;
  saveProfile(profile);
}
