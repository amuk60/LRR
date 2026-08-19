// shared/ui/app.js — 화면 라우터 + 전역 상태 (트랙 F · 통합자)
//
// 화면 모듈 계약 (shared/ui 안에서만 통하는 약속):
//   · 각 s*.js 는 `render(app)` 하나만 export 한다.
//   · render 는 <section> 을 만들어 **반환만** 한다. 직접 document 에 붙이지 않는다.
//   · 화면 모듈은 app.js 를 import 하지 않는다 — 필요한 건 전부 인자 `app` 으로 받는다(순환 import 방지).
//   · app = { state, go, el, odi, setOdiPose, thumb, categoryFace, runRecommend,
//              updateProfile, reloadProfile, recordVisit,
//              applyPreSignal, applyPostSignal, seedFromWorldcup, resetAll, injectPersona }
//
// 파이프라인 순서(하드필터 → 점수 → 정렬 → 뽑기 → 분해)는 이 파일이 아니라
// shared/pipeline.js 의 몫이다. 여기서는 화면만 갈아끼운다.

import { getAllRestaurants } from '../../restaurants/data.js';
import { loadProfile, saveProfile, resetAll, injectPersona } from '../../restaurants/storage.js';
import { applyPreSignal, applyPostSignal, seedFromWorldcup } from '../../taste/learning.js';
import { buildContext, recommend, nextSeed, requestBrowserLocation } from '../pipeline.js';
import {
  getCandidates, candidateSourceLabel, isLive, clearLiveCandidates, getTagState,
} from '../source.js';
import { loadNearbyCandidates, tagCurrentCandidates } from '../kakao-source.js';

import * as S0 from './s0-worldcup.js';
import * as S1 from './s1-input.js';
import * as S2 from './s2-result.js';
import * as S2b from './s2b-reject.js';
import * as S3 from './s3-feedback.js';
import * as S3b from './s3b-learned.js';

const SCREENS = { S0, S1, S2, S2b, S3, S3b };

// ── 전역 상태 ─────────────────────────────────────────────
// S1 기본값은 발표 리허설 기준(9장): 겁나배고픔 / 도보 / 10분.

export const state = {
  screen: 'S0',

  mode: 'hungry',        // 'hungry' | 'gourmet' | 'challenge'
  hangover: false,
  transport: 'walk',     // 'walk' | 'bike' | 'car'
  maxMinutes: 10,

  worldcupDone: false,
  worldcupWinner: null,

  // restaurants/storage.js 가 준 Profile. 학습 결과가 여기 쌓인다.
  profile: loadProfile(),

  // 이번 세션에만 사는 것들. 새로고침하면 사라지는 게 맞다 — 프로필과 다른 층이다.
  session: {
    rejectedCategories: [],
    rejectedSubCategories: [],
    closedTodayIds: [],
    maxMinutesOverride: null,
    keepRejections: false,   // 「막다른 조건」 시연 한 번만 거부 목록을 유지한다
  },

  // null 이면 목데이터 48곳의 무게중심을 쓴다. 위치 권한이 없어도 앱은 그대로 돈다(AC-23).
  location: null,
  locationLabel: '식당 밀집 지역 중심',

  picked: null,          // 식당 & { estimated_minutes, total, breakdown[] }
  alternatives: [],
  top: [],               // 상위 5곳 — 학습 전후 순위를 대볼 때 쓴다
  candidateCount: 0,
  relaxed: null,         // 후보 0곳이라 완화를 썼으면 그 단계
  rankChange: null,      // 학습 전후 순위표 — S3 에서 채우고 S1 이 보여 준다
  changeNote: '',        // S2b·[닫혀있어요] 를 거친 뒤 "무엇이 바뀌었는지" 1줄

  visitTaste: null,      // 'tasty' | 'bad'
  visitWait: null,       // 'wait_green' | 'wait_red'
};

// ── DOM 헬퍼 ──────────────────────────────────────────────
// el('button', { class:'btn', text:'골라줘', onClick: fn }, ...children)

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, value);
  }

  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child);
  }
  return node;
}

// ── 카테고리 얼굴 (사진이 없어서 색 + 이모지로 대신한다) ──
// 사진 업로드는 SPEC 3장 Out of Scope 다. 빈 회색 네모 대신 카테고리별 색 블록을 쓴다 —
// 없는 걸 감추는 게 아니라, 없는 대로 의도한 모양이 되게.

const CATEGORY_FACE = {
  '한식': { emoji: '🍚', hue: 14 },
  '중식': { emoji: '🥟', hue: 2 },
  '일식': { emoji: '🍣', hue: 205 },
  '양식': { emoji: '🍝', hue: 38 },
  '분식': { emoji: '🌶️', hue: 352 },
  '아시안': { emoji: '🍜', hue: 150 },
  '치킨·버거': { emoji: '🍗', hue: 28 },
  '카페·디저트': { emoji: '🍰', hue: 285 },
};

const DEFAULT_FACE = { emoji: '🍽️', hue: 210 };

export function categoryFace(category) {
  return CATEGORY_FACE[category] ?? DEFAULT_FACE;
}

// ── 마스코트 오디 ─────────────────────────────────────────
//
// 루트의 `odi-poses.png` 한 장(4열 × 3행 = 12포즈)을 CSS 스프라이트로 잘라 쓴다.
// 화면마다 상황에 맞는 포즈가 말풍선을 들고 서 있다 — 파파고 캐릭터처럼 계속 따라다니는 셈.
//
// 아래 [열, 행] 은 시트에서 왼쪽 위가 [0, 0] 이다. 새 포즈를 쓰려면 여기에만 추가한다.

const MASCOT_SRC = 'odi-poses.png';

const ODI_POSE = {
  explore: [3, 2],   // 「맛집 탐험중!」 깃발 — 시작
  curious: [2, 0],   // 물음표, 갸웃 — 물어볼 때
  ask: [2, 1],       // 「오늘 뭐 먹지?」 메모 — 상태 입력
  proud: [3, 0],     // 반짝 + 엄지척 — 추천 내밀 때
  search: [3, 1],    // 돋보기 — 다시 찾는 중
  eating: [1, 2],    // 치킨 들고 먹는 중 — 방문 후
  love: [1, 0],      // 하트, 만세 — 피드백 고마울 때
};

function poseStyle(pose) {
  const [col, row] = ODI_POSE[pose] ?? ODI_POSE.ask;
  return `--pose-col: ${col}; --pose-row: ${row}`;
}

/** 오디 + 말풍선. 말풍선 안에 그 화면의 제목·설명을 넣는다. */
export function odi(pose, ...children) {
  return el('div', { class: 'odi' },
    el('div', { class: 'odi__figure', style: poseStyle(pose), 'aria-hidden': 'true' }),
    el('div', { class: 'odi__bubble' }, children),
  );
}

/** 화면을 다시 그리지 않고 포즈만 바꾼다 (예: 피드백을 다 고르면 하트 포즈로). */
export function setOdiPose(odiNode, pose) {
  odiNode.firstElementChild.setAttribute('style', poseStyle(pose));
}

// ── 스플래시 ──────────────────────────────────────────────
//
// index.html 에 미리 박혀 있는 #splash 를 잠깐 보여 주고 지운다.
// 이미지 로딩을 기다리지 않는다 — 로고가 늦게 뜨더라도 앱 진입이 막히면 안 된다.
// 로고는 로컬 파일이라 실제로는 즉시 뜬다.

const SPLASH_HOLD_MS = 1200;   // 로고를 보여 주는 시간
const SPLASH_FADE_MS = 420;    // styles.css 의 .splash transition 과 맞춘다

function startSplash() {
  const splash = document.getElementById('splash');
  if (!splash) return;

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    splash.classList.add('splash--out');
    window.setTimeout(() => splash.remove(), SPLASH_FADE_MS);
  };

  splash.addEventListener('click', close);   // 발표 중 기다리기 싫으면 눌러서 건너뛴다
  window.setTimeout(close, SPLASH_HOLD_MS);
}

// 스프라이트가 아직 없으면 캐릭터 자리를 아예 비운다 — 깨진 이미지 대신 말풍선만 뜬다.
// 나중에 파일만 루트에 넣으면 코드는 그대로 두고 캐릭터가 살아난다.
function probeMascot() {
  if (typeof Image !== 'function' || !document.body) return;
  const probe = new Image();
  probe.onload = () => { document.body.dataset.mascot = 'on'; };
  probe.src = MASCOT_SRC;
}

/** 카테고리 색 블록. size 는 'lg'(대표 카드) 또는 'sm'(목록 행). */
export function thumb(category, size = 'sm') {
  const face = categoryFace(category);
  return el('div', {
    class: `thumb thumb--${size}`,
    style: `--hue: ${face.hue}`,
    'aria-hidden': 'true',
    text: face.emoji,
  });
}

// ── 위치 (F14 · AC-23) ────────────────────────────────────
//
// 위치 권한은 **있으면 좋은 것**이지 없으면 못 도는 것이 아니다.
// 거부·실패·미지원 어느 경우에도 예외를 던지지 않고 기본 위치로 계속 간다.
// 그래서 아래 함수는 reject 하지 않는다 — 항상 {ok, reason} 으로 resolve 한다.

/**
 * GPS 로 내 위치를 받고, 성공하면 그 주변 **실제 가게**를 후보로 갈아끼운다.
 *
 * 카카오 검색은 여기서 **딱 한 번** 돈다. recommend() 안에서 부르지 않는 이유가
 * AC-26 이다 — 추천 1회당 외부 API 호출은 0회여야 한다.
 *
 * 두 단계가 따로 실패할 수 있어서 결과도 따로 돌려준다:
 *   · 위치 실패 → 목데이터 무게중심으로 계속 (AC-23)
 *   · 위치는 됐는데 카카오 실패 → 내 위치 + 목데이터 48곳으로 계속
 * 어느 쪽도 예외를 던지지 않는다.
 *
 * @returns {Promise<{ok:boolean, reason?:string, live?:{ok:boolean, count?:number, reason?:string}}>}
 */
export async function useMyLocation() {
  const result = await requestBrowserLocation();
  if (!result.ok) return result;

  state.location = result.coords;
  state.locationLabel = '내 위치';

  const live = await loadNearbyCandidates({
    lat: result.coords.lat,
    lng: result.coords.lng,
    transport: state.transport,
    maxMinutes: state.maxMinutes,
  });

  // 카카오 결과에는 태그가 없다. 태그가 없으면 숙취 배수가 아무 일도 안 하므로
  // 첫 추천 전에 채워 둔다(45곳 9초쯤). 실패해도 태그 없이 그대로 간다.
  const tags = live.ok ? await tagCurrentCandidates() : null;

  return { ...result, live, tags };
}

/**
 * 앱을 켤 때 조용히 실제 가게로 갈아끼운다 (#1 "없는 가게가 나온다" 대응).
 *
 * 예전에는 [내 위치 쓰기] 를 **눌러야만** 실시간이 됐다. 그래서 앱을 열면 늘
 * 목데이터 48곳(실재하지 않는 가게 이름)이 먼저 보였다.
 *
 * 화면 렌더를 막지 않는다 — 위치·검색·태깅은 스플래시와 S0 월드컵 뒤에서 돌고,
 * 끝나면 그때 S1 을 다시 그린다. 사용자가 이미 추천을 받는 중(S2 이후)이면
 * 화면을 흔들지 않고 다음 추천부터 반영된다.
 *
 * 실패하면 아무 일도 일어나지 않는다 — 목데이터로 남고, S1 배너가 그 사실을 알린다.
 */
export async function bootstrapLiveCandidates() {
  const result = await useMyLocation();
  if (!result.ok || !result.live?.ok) return result;

  if (state.screen === 'S0' || state.screen === 'S1') {
    render('none', false);
  }
  return result;
}

/** 수동 선택 — 식당 한 곳을 기준점으로 삼는다. 없는 좌표를 지어내지 않으려고 실제 데이터를 쓴다. */
export function setLocationTo(restaurantId) {
  if (!restaurantId) {
    state.location = null;
    state.locationLabel = '식당 밀집 지역 중심';
    // 목데이터 무게중심으로 돌아가는 참이니 실시간 후보도 같이 내려놓는다.
    // 수원 좌표에 서울 가게 목록이 붙어 있으면 이동시간이 통째로 거짓이 된다.
    clearLiveCandidates();
    return;
  }
  const place = getCandidates().find((r) => r.id === restaurantId);
  if (!place) return;
  state.location = { lat: place.lat, lng: place.lng };
  state.locationLabel = `${place.name} 근처`;
}

// ── 프로필 쓰기 ───────────────────────────────────────────
//
// taste/learning.js 세 함수는 **원본을 안 고치고 새 profile 을 돌려준다.**
// 반환값을 안 받으면 학습이 통째로 사라진다 — OWNERS.md 「공통 약속」 참고.
// 그래서 갱신은 반드시 이 함수를 거친다. 화면이 직접 state.profile 을 건드리지 않는다.

/** 새 profile 로 갈아끼우고 즉시 저장한다. 새로고침해도 남는다(AC-24). */
export function updateProfile(next) {
  state.profile = next;
  saveProfile(next);
  return next;
}

/** 저장소에서 다시 읽어 온다. resetAll()·injectPersona() 뒤에 부른다. */
export function reloadProfile() {
  state.profile = loadProfile();
  return state.profile;
}

/** 방문 이력 한 줄. 최근 방문 감점(Novelty)과 `도전` 모드 제외가 이걸 본다. */
export function recordVisit(place, now = Date.now()) {
  return {
    ...state.profile,
    visitHistory: [
      ...state.profile.visitHistory,
      { storeId: place.id, category: place.category, subCategory: place.sub_category, ts: now },
    ],
  };
}

// ── 추천 실행 ─────────────────────────────────────────────
//
// 화면 다섯 장이 전부 이걸 부른다. 파이프라인 순서는 shared/pipeline.js 가 지킨다.
//
// 시드는 pick/rank.js 의 nextSeed() 가 공급한다("session#0", "session#1", ...).
// 여기서 따로 세지 않는다 — 시드를 만드는 곳이 둘이면 재현이 안 된다.
// 고정값을 쓰면 매번 같은 집만 나와 M7("매번 다른 추천")이 깨지고,
// Math.random() 은 자동 테스트가 재현이 안 돼서 금지다.

/**
 * state 를 건드리지 않고 상위 5곳만 미리 뽑아 본다.
 *
 * 학습 전후 순위를 대보려면 "지금 프로필로 다시 뽑으면 어떻게 되나"가 필요한데,
 * runRecommend() 를 쓰면 화면에 뜬 추천까지 바뀌어 버린다.
 * top 은 점수순 정렬이라 시드와 무관하므로 아무 시드나 넣어도 같은 답이 나온다.
 */
export function previewTop(profile = state.profile) {
  const ctx = buildContext({
    state, profile, session: state.session, location: state.location,
  });
  return recommend(getCandidates(), ctx, 'preview').top;
}

/**
 * 지금 화면 상태로 추천을 한 번 돌리고 결과를 state 에 넣는다.
 * @returns {{picked:object|null, candidateCount:number, relaxed:object|null, elapsedMs:number}}
 */
export function runRecommend() {
  const ctx = buildContext({
    state,
    profile: state.profile,
    session: state.session,
    location: state.location,
  });

  const result = recommend(getCandidates(), ctx, nextSeed());

  state.picked = result.picked;
  state.alternatives = result.alternatives;
  state.top = result.top;              // 순위 비교(학습 전후)에 쓴다
  state.candidateCount = result.candidateCount;
  state.relaxed = result.relaxed;

  return result;
}

// ── 라우터 ────────────────────────────────────────────────
//
// 전환에 방향을 준다. 깊이 들어가면 오른쪽에서 밀려오고, 돌아 나오면 왼쪽에서 밀려온다.
// 깊이는 아래 표가 정한다 — S2b(거부 이유)와 S3(방문 후)는 둘 다 S2 보다 한 겹 안쪽이다.

const NAV_DEPTH = { S0: 0, S1: 1, S2: 2, S2b: 3, S3: 3, S3b: 4 };

// 앱바에 뒤로가기를 띄울 화면과, 눌렀을 때 돌아갈 곳. 없는 화면은 뒤로가기가 안 보인다.
const BACK_TO = { S2: 'S1', S2b: 'S2', S3: 'S2' };

const APPBAR_TITLE = {
  S0: '취향 알아보기',
  S1: '오디',
  S2: '오디의 추천',
  S2b: '거부 이유',
  S3: '방문 후기',
  S3b: '오디가 배운 것',
};

// CSS 의 화면 전환 애니메이션 중 가장 긴 것(들어오는 300ms)과 맞춰 둔다.
const TRANSITION_MS = 300;

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/**
 * 어떤 전환을 쓸지 고른다.
 *   forward/back — 화면이 실제로 바뀔 때. 방향은 NAV_DEPTH 비교로.
 *   refresh      — 같은 화면인데 내용이 달라졌을 때(재추천 등). 화면은 안 밀고 카드만 올라온다.
 *   none         — 같은 화면에서 값만 토글했을 때. 아무것도 움직이지 않는다.
 */
function pickTransition(from, to, explicit) {
  if (explicit) return explicit;
  if (from == null || from === to) return 'none';
  return NAV_DEPTH[to] >= NAV_DEPTH[from] ? 'forward' : 'back';
}

/**
 * 화면을 바꾼다.
 * @param {string} screen
 * @param {{transition?: 'forward'|'back'|'refresh'|'none'}} [options]
 *        내용만 갈아끼우는 재추천이면 `{ transition: 'refresh' }` 를 준다.
 */
export function go(screen, options = {}) {
  if (!SCREENS[screen]) throw new Error(`모르는 화면: ${screen}`);
  const from = state.screen;
  state.screen = screen;
  render(pickTransition(from, screen, options.transition), from !== screen);
}

const app = {
  state, go, el, odi, setOdiPose, thumb, categoryFace,
  runRecommend,
  // 프로필 쓰기
  updateProfile, reloadProfile, recordVisit,
  previewTop,
  // 학습 (taste/) — 전부 새 profile 을 반환한다
  applyPreSignal, applyPostSignal, seedFromWorldcup,
  // 저장소 (restaurants/)
  resetAll, injectPersona,
  // 위치
  useMyLocation, setLocationTo, getAllRestaurants,
  // 후보 공급원 (목데이터 48곳 / 카카오 실시간) — shared/source.js
  getCandidates, candidateSourceLabel, isLive, getTagState,
};

/** 앱바 제목·뒤로가기를 지금 화면에 맞춘다. 앱바는 #app 밖이라 화면 전환에 안 휩쓸린다. */
function syncAppbar() {
  const title = document.getElementById('appbar-title');
  if (title) title.textContent = APPBAR_TITLE[state.screen] ?? '점메추';

  const tag = document.getElementById('screen-tag');
  if (tag) tag.textContent = state.screen;

  const back = document.getElementById('appbar-back');
  if (!back) return;

  const target = BACK_TO[state.screen];
  back.hidden = target == null;
  back.onclick = target == null ? null : () => go(target);
}

function render(mode = 'none', screenChanged = false) {
  const root = document.getElementById('app');

  // 앞선 전환이 아직 끝나지 않았으면(연타) 즉시 정리하고 새로 시작한다.
  for (const leaving of root.querySelectorAll('[data-leaving]')) leaving.remove();
  root.classList.remove('app--animating');
  root.style.height = '';

  const previous = root.firstElementChild;
  const next = SCREENS[state.screen].render(app);

  syncAppbar();

  if (!previous || mode === 'none' || prefersReducedMotion()) {
    root.replaceChildren(next);
    if (screenChanged) window.scrollTo(0, 0);
    return;
  }

  const fromHeight = root.offsetHeight;

  next.classList.add(`screen--in-${mode}`);
  previous.classList.add(`screen--out-${mode}`);
  previous.dataset.leaving = '';
  previous.setAttribute('aria-hidden', 'true');

  // 나가는 화면은 겹쳐 두고, 들어오는 화면이 흐름의 자리를 바로 차지한다.
  root.replaceChildren(previous, next);

  // 두 화면 높이가 다르면 컨테이너가 툭 끊긴다. 높이도 같이 따라가게 한다.
  const toHeight = next.offsetHeight;
  root.classList.add('app--animating');
  root.style.height = `${fromHeight}px`;
  requestAnimationFrame(() => { root.style.height = `${toHeight}px`; });

  window.setTimeout(() => {
    previous.remove();
    root.classList.remove('app--animating');
    root.style.height = '';
  }, TRANSITION_MS);

  if (screenChanged) window.scrollTo(0, 0);
}

probeMascot();
render();
startSplash();

// 실제 가게로 갈아끼우기를 곧바로 시작한다. 화면은 기다리지 않는다 —
// 위치 권한을 거부하거나 실패하면 목데이터로 남고 S1 배너가 그 사실을 알린다.
bootstrapLiveCandidates();

// 콘솔에서 바로 부를 수 있게 걸어 둔다 — OWNERS.md 「검증 명령」이 이걸 전제로 한다.
// 동적 import 라 테스트 파일이 앱 첫 화면 로딩을 붙잡지 않는다.
import('../tests.js').then((tests) => {
  window.runSpecTests = tests.runSpecTests;
  window.runGoldenCases = tests.runGoldenCases;
  console.log('%c오디 — 콘솔에서 runSpecTests() 또는 runGoldenCases()', 'color:#ee7052;font-weight:bold');
}).catch((error) => {
  console.warn('shared/tests.js 로딩 실패:', error.message);
});
