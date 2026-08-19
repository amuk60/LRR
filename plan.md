# 점메추 엔진 구현 계획 (plan.md)

> Spec: `신형진SPEC_압축.md` (SPEC.md 압축판) · 발표 2026-08-20(목) 13:00 · 팀 6명
> 세부 체크리스트는 `tasks.md` 참고. 이 문서는 "왜 이렇게 쪼갰는지"와 "각 단계의 눈확인 기준"을 담는다.

## 목표

SPEC의 Must 7개(M1~M7) + 화면 4개(S0~S3) + 수용기준 27개(AC-01~27)를 **하루 안에**, 6명이 서로 막지 않고 동시에 만든다.

## 아키텍처 결정

- **번들러/프레임워크 없음.** 서버·DB·배포가 Out of Scope이므로 `index.html` + ES 모듈(`<script type="module">`)만 쓴다. 번들러가 없으면 6명이 각자 자기 `.js` 파일만 건드리게 되어 **git 충돌이 원천적으로 안 생긴다.**
- 로컬 실행은 `file://`에서 ES 모듈 import가 막히므로 `python -m http.server` 같은 정적 서버로 연다(팀 전원 동일 커맨드 공유).
- 상태 저장은 `localStorage` 하나로 통일(M6/7장 "브라우저 저장소를 메인으로").
- 확률적 로직(softmax pick, AC-07/10/14~16)은 **시드 고정 의사난수(mulberry32 등)** 를 써서 재현 가능하게 한다 — 9장 자동 테스트 요구사항.

## 파일 구조 (담당자 = 아래 트랙 A~F, 1인 1파일이 원칙)

```
LR/
├─ index.html                  # 실제 앱 진입점 (Track F)
├─ styles.css                  # 공통 스타일 (Track F)
├─ src/
│  ├─ data.js                  # 목데이터 48곳 + 어댑터 인터페이스 (Track A)
│  ├─ storage.js                # localStorage 로드/저장/초기화/페르소나 주입 (Track A)
│  ├─ distance.js               # haversine + 이동시간 추정식 (Track B)
│  ├─ filters.js                 # hard filter 파이프라인 (Track B)
│  ├─ score.js                   # 점수식 6항 + 모드 프리셋 + 숙취 배수 + 기여분해 (Track C)
│  ├─ rank.js                    # 정렬·softmax pick·대안 2곳·완화제안 (Track D)
│  ├─ learning.js                # 사전/사후 피드백 갱신 + 클램프 + 월드컵 시드 (Track E)
│  ├─ pipeline.js                # 위 모듈을 엮는 recommend() (Phase 3, D+F 합작)
│  └─ ui/
│     ├─ app.js                  # 화면 라우터 + 전역 상태 (Track F)
│     ├─ s0-worldcup.js          # 이상형 월드컵 (Track F, E 지원)
│     ├─ s1-input.js             # 상태 입력 (Track F)
│     ├─ s2-result.js            # 결과 + 점수분해 카드 (Track F, C/D 지원)
│     ├─ s2b-reject.js           # 거부 이유 (Track F, E 지원)
│     └─ s3-feedback.js          # 방문 후 피드백 (Track F, E 지원)
├─ tests.js                      # runSpecTests() — AC-01~27 (전원 분담, Phase 6)
└─ demo/                         # 트랙별 단독 검증용 데모 페이지 (각자 자기 것만 생성)
   ├─ data-demo.html / distance-demo.html / filter-demo.html
   └─ score-demo.html / rank-demo.html / learning-demo.html
```

## 담당 배정 (6명)

| 트랙 | 담당 영역 | SPEC 대응 |
|---|---|---|
| A | 데이터 · 저장소 | M1, 6장, AC-24/25/26/27 |
| B | 이동수단 필터 · 거리추정 | M2, 5.2절, AC-01~04, AC-09, AC-21 |
| C | 점수 엔진 | M3, 5.3절, AC-07/08/09 |
| D | 순위·설명·선택 | M5, M7, 5.1/5.4절, AC-05/06/10/20/22 |
| E | 2층 학습 · 콜드스타트 | M4, M6, 5.5절, AC-11~19 |
| F | UI 4화면 · 라우팅 · 통합 총괄(HJ) | 4장, 7장, AC-21/23, 최종 조립 |

각 트랙 이름표는 팀 내부에서 실제 이름으로 바꿔서 tasks.md 상단에 채워 넣는다.

## 전역 제약 (모든 단계에 암묵적으로 적용)

- 추천 1회당 외부 API 호출 0회 (전부 목데이터/추정식, AC-26).
- 편식(hard filter)은 어떤 완화 로직으로도 풀리지 않는다 (AC-16/20).
- 가게 가중치는 항상 `[-60, +60]` 클램프. 감점은 후보를 제거하지 않는다 — 제거는 hard filter만 한다(AC-22).
- 태그 어휘는 `해장`·`기름진` 두 개만 점수 계산에 쓰고 나머지는 자유(6장).
- 확률 로직은 시드 고정 RNG로 재현 가능해야 한다(9장).

---

## 진행 단계 (Phase) — 작게, 순서대로 쌓이게

### Phase 0 — 계약 확정 (전원 동기화, 20분, 블로킹 아님)

**목적:** 6명이 서로의 함수를 몰라도 자기 모듈을 완성할 수 있도록, 모든 모듈의 입출력 시그니처를 먼저 못 박는다. 이 Phase가 끝나야 Phase 1이 "진짜 병렬"이 된다.

- [ ] 아래 "모듈 계약" 절의 시그니처 그대로 **빈 스텁 파일 6개**를 만든다 (throw 'not implemented'만 있는 상태). 담당: F(HJ), 5분이면 끝남.
- [ ] 각자 자기 스텁 파일을 받아 확인 — 눈확인: 6개 파일이 모두 `import`는 되지만 호출하면 에러가 나는 상태.

→ **이 시점부터 Phase 1의 A~F 6개 트랙은 완전히 동시에 진행 가능.**

### Phase 1 — 병렬 트랙 (A~F 동시 진행, 각자 자기 파일 + 데모 페이지)

각 트랙은 "구현 → 데모 페이지로 눈으로 확인" 사이클을 2~3번 반복한다. 다른 트랙 완성을 기다리지 않는다(필요하면 계약에 정의된 가짜 입력을 직접 만들어 테스트).

- Track A, B, C, D, E, F 세부 스텝은 `tasks.md` 참조.
- 각 트랙 마지막 스텝은 반드시 "데모 페이지에서 결과가 화면에 보이는 상태"로 끝난다.

### Phase 2 — 1차 통합: 데이터→필터→거리 연결

**선행 조건:** Track A, B 완료.

- [ ] `filter-demo.html`에서 `data.js`의 실제 48곳 + `storage.js`의 실제 저장된 편식 목록을 사용하도록 교체.
- 눈확인: 이동수단/최대 이동시간을 바꾸면 필터 통과 후보 수가 실시간으로 바뀐다.

### Phase 3 — 2차 통합: 점수·순위 파이프라인 완성 (`pipeline.js`)

**선행 조건:** Track B, C, D 완료.

- [ ] `pipeline.js`에 `recommend(candidates, ctx)` 작성 — hard filter → score → sort top-5 → softmax pick → 대안 2곳 반환까지 한 번에.
- [ ] `rank-demo.html`을 `pipeline.js` 기반으로 전환.
- 눈확인: 목데이터 48곳 기준, 모드/숙취 토글을 바꾸면 추천 1곳 + 점수분해 카드 + 대안 2곳이 300ms 이내로 갱신된다(AC-27 체감 확인, 정밀 측정은 Phase 6).

### Phase 4 — 3차 통합: 학습 엔진을 저장소·파이프라인에 연결

**선행 조건:** Track A, E, Phase 3 완료.

- [ ] `learning.js`의 갱신 결과를 `storage.js`의 프로필에 반영 → 다음 `recommend()` 호출에 즉시 반영되는지 확인.
- 눈확인: `learning-demo.html`에서 🤮 누른 뒤 같은 페이지에서 `recommend()`를 다시 호출하면 그 가게 총점이 직전보다 낮게 나온다.

### Phase 5 — UI 4화면 조립 (S0~S3)

**선행 조건:** Phase 3, 4 완료. Track F는 Phase 1에서 이미 정적 마크업 4장을 만들어둔 상태.

- [ ] `app.js` 라우터에 실제 `pipeline.js`/`learning.js`/`storage.js` 연결.
- [ ] S1 "골라줘" → S2 실제 추천 카드.
- [ ] S2 "이건 싫어" → S2b 거부이유 3버튼 → 즉시 재추천 + "무엇이 바뀌었는지" 1줄.
- [ ] S2 "여기 갈래" → S3 😋/🤮·🟢/🔴 → 갱신된 가중치/순위 변화 표시.
- [ ] S0 월드컵 8강 3라운드(건너뛰기 가능) → S1.
- 눈확인: 새로고침 없이 S0→S1→S2→S2b→S2→S3→S1 전체 플로우가 마우스 클릭만으로 끝까지 돈다.

### Phase 6 — 자동 테스트 (`tests.js: runSpecTests()`) + 골든케이스 6개

**분담 (자기 트랙이 만든 로직을 자기가 검증):**

| 담당 | AC 번호 |
|---|---|
| A | AC-24, 25, 26, 27 |
| B | AC-01, 02, 03, 04, 09 |
| C | AC-07, 08 |
| D | AC-05, 06, 10, 20, 22 |
| E | AC-11~19 |
| F | AC-21, 23 + 골든케이스 6개 대조 |

- [ ] 각자 담당 AC를 `tests.js`에 `assert` 형태로 추가 (콘솔에서 `runSpecTests()` 실행 시 PASS/FAIL 출력).
- [ ] 9장 "픽스처 조건" 먼저 확인: 양고기 2곳↑, 해장/기름진 태그 3곳↑, hard filter 통과 후보 5곳↑, 거부 카테고리 목데이터 2곳↑, 20회 페르소나에 🤮 5건↑. 미충족이면 FAIL 처리(SKIP 금지).
- 눈확인: 콘솔에 `27/27 PASS` 로그.

### Phase 7 — 캘리브레이션 (실측 3곳)

- [ ] 담당 1~2명이 실제로 가까운/중간/먼 식당 3곳을 도보로 이동, 실측 시간 기록.
- [ ] `distance.js` 추정치와 대조해 오차표 작성. ±20% 벗어나면 λ 보정 후 재측정.
- 눈확인: 오차표(실측 vs 추정 vs 오차%) 3행짜리 표 완성.

### Phase 8 — 예외 처리 통합 점검

- [ ] 7장 "반드시 막는 것" 5개 항목을 실제로 하나씩 재현해서 확인 (새로고침 학습소실 / 닫힌곳 추천 / 후보0개 / 학습붕괴 / 위치권한거부).
- 눈확인: 5개 항목 모두 의도한 폴백 화면·문구가 뜬다.

### Phase 9 — 발표 리허설 루틴

- [ ] 9장 "발표 직전 루틴" 그대로 1회 실행: [전체 초기화] → 페르소나 강제 주입 → S1 기본값 확인 → 시연 1회 → 재초기화·재주입.
- 눈확인: 리허설이 끊김 없이 끝까지 돈다.

---

## 모듈 계약 (Phase 0에서 스텁으로 고정)

```js
// data.js
/** @typedef {{id:string,name:string,category:string,sub_category:string,
 *  lat:number,lng:number,price_level:number,
 *  open_hours:[number,number][],closed_days:string[],tags:string[]}} Restaurant */
export function getAllRestaurants() /* : Restaurant[] */ {}

// storage.js
export function loadProfile() /* : Profile */ {}
export function saveProfile(profile) {}
export function resetAll() {}
export function injectPersona(count /* 0|5|20 */) {}
/** @typedef {{categoryWeights:Record<string,number>, storeWeights:Record<string,number>,
 *  dislikedSubCategories:string[], visitHistory:{storeId:string,category:string,
 *  subCategory:string,ts:number}[], worldcupDone:boolean}} Profile */

// distance.js
export function haversineKm(lat1,lng1,lat2,lng2) /* : number */ {}
export function estimateMinutes(distanceKm, transport /* 'walk'|'bike'|'car' */) /* : number */ {}

// filters.js
/** @typedef {{userLat:number,userLng:number,transport:string,maxMinutes:number,
 *  nowHour:number,nowDay:string,mode:string,dislikedSubCategories:string[],
 *  sessionRejectedCategories:string[],sessionRejectedSubCategories:string[],
 *  closedTodayIds:string[],recentVisitStoreIds7d:string[]}} FilterCtx */
export function hardFilter(candidates, ctx /* FilterCtx */) /* : (Restaurant & {estimated_minutes:number})[] */ {}

// score.js
export const MODE_PRESETS = {}; // hungry|gourmet|challenge -> weights + defaultMaxMinutes + temp
export function scoreCandidate(candidate, ctx)
  /* : {total:number, breakdown:{label:string, value:number}[]} */ {}

// rank.js
export function rankAndPick(scoredCandidates, k, rngSeed)
  /* : {picked:object, alternatives:object[], top:object[]} */ {}
export function suggestRelaxation(ctx) /* : {step:string, newCtx:FilterCtx}[] */ {}

// learning.js
export function applyPreSignal(profile, reason /* 'too_far'|'not_today'|'ate_recently' */, target) {}
export function applyPostSignal(profile, storeId, category, feedback /* 'tasty'|'bad'|'wait_green'|'wait_red' */) {}
export function seedFromWorldcup(profile, winnerCategories) {}
export function clamp(w) { return Math.max(-60, Math.min(60, w)); }
```

**점수 분해(breakdown) 규칙 (AC-05/06 핵심)**: `score.js`가 각 가중항(Taste·Time·Quality·Diversity·Novelty·Price)에 모드 가중치와 숙취 배수를 곱한 값을 `breakdown` 라인 하나씩으로 만들고, Recent 감점을 마지막에 별도 라인(음수)으로 추가한다. **모드 가중치가 0인 항은 breakdown에서 아예 제외**(예: `겁나배고픔` 모드의 Novelty). `breakdown` 합계가 `total`과 항상 일치하도록 반올림은 마지막 항에서만 조정한다. `rank.js`는 이 `breakdown`을 그대로 전달만 하고 가공하지 않는다.

---

## Self-Review (SPEC 커버리지 확인)

- M1~M7 → Phase 1 트랙 A~E + Phase 5에서 전부 구현.
- S0~S3 4화면 → Phase 1(F 정적 마크업) + Phase 5(로직 연결).
- 3장 Out of Scope 항목(평점 가중합, 친구방 공유, 중간지점, 입맛유사도%, 도장깨기/UGC, 컨디션 5종) → 계획에 포함하지 않음(의도적).
- AC-01~27 → Phase 6 표에서 전원에게 분담 완료.
- 9장 검증방법(자동테스트/골든케이스/캘리브레이션/리허설/픽스처조건) → Phase 6·7·9에 각각 대응.
- 10장 한계 3개(이동시간 추정/자체피드백만/1인 검증) → Phase 7에서 오차표로, 발표 스크립트에 그대로 반영(코드 작업 아님, 발표자료 준비 항목으로 tasks.md에 별도 표기).

## 실행 방법 안내

이 계획은 **6명의 팀원**이 각자 담당 트랙을 동시에 실행하는 것을 전제로 한다. Claude Code로 각 트랙을 진행할 때는:
- 트랙별로 별도 세션(또는 서브에이전트)을 하나씩 붙여 `tasks.md`의 해당 섹션만 지시하면 서로 파일이 겹치지 않아 충돌 없이 병렬 실행 가능.
- Phase 0(계약 스텁)만 먼저 순차로 끝내고, 그 다음부터 6개 트랙을 동시에 돌린다.
