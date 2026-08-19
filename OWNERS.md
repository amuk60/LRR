# OWNERS — 누가 무엇을 소유하나

> 점메추 엔진 팀 (6명) · 발표 2026-08-20(목) 13:00
> **이 파일은 통합자만 수정한다.** 바꿀 게 있으면 카톡으로 요청.

## 소유권 지도

원칙: **폴더 하나 = 사람 하나.** 6명이므로 작업 폴더 5개 + `shared/`, 통합자는 전담.

| 폴더 | 트랙 | 담당 | 카톡 | 하는 일 |
|------|------|------|------|---------|
| `restaurants/` | A | 엄유경 | @____ | 식당 48곳 목데이터, 내 취향 저장·불러오기·초기화 |
| `travel/`      | B | 최용석 | @____ | 얼마나 걸리나(거리·이동시간), 갈 수 있나(영업시간·편식·거부) |
| `score/`       | C | 이상현 | @____ | 점수 매기기 6항 + 모드 프리셋 + 숙취 배수 + 점수 분해 |
| `pick/`        | D | 신형진 | @____ | 줄 세우기·한 곳 뽑기·대안 2곳·조건 완화 제안 |
| `taste/`       | E | 전원희 | @____ | 눌린 버튼으로 취향 학습, 월드컵 시드, 콜드스타트 |
| `shared/` + 루트 `index.html`·`styles.css` | F | **통합자 = 신우철** | @____ | 화면 4장, 라우팅, 조립(`pipeline.js`), 테스트 집계 |

> 폴더 이름은 **화면에서 보이는 물건 이름**으로 지었다. `frontend`/`backend`/`utils` 같은 말은 쓰지 않는다.

### 폴더 안에 무엇이 들어가나

| 폴더 | 파일 |
|------|------|
| `restaurants/` | `data.js` `storage.js` `demo.html` `tests.js` |
| `travel/`      | `distance.js` `filters.js` `demo.html` `tests.js` |
| `score/`       | `score.js` `demo.html` `tests.js` |
| `pick/`        | `rank.js` `demo.html` `tests.js` |
| `taste/`       | `learning.js` `demo.html` `tests.js` |
| `shared/`      | `pipeline.js` `tests.js`(집계) `ui/app.js` `ui/s0-worldcup.js` `ui/s1-input.js` `ui/s2-result.js` `ui/s2b-reject.js` `ui/s3-feedback.js` |
| 루트 | `index.html` `styles.css` (통합자 소유) |

**데모 페이지와 테스트 파일은 각자 자기 폴더 안에 둔다.** 공용 `demo/`·루트 `tests.js`를 쓰면 6명이 같은 파일을 동시에 고쳐 충돌한다.
`shared/tests.js`는 각 폴더의 `tests.js`를 import 해서 `runSpecTests()` 하나로 합치기만 한다 — 통합자만 고친다.

## 규칙 3줄

1. **내 폴더 밖은 읽기만.** 고칠 게 있으면 카톡으로 부탁한다.
2. 루트 `CLAUDE.md`와 이 파일은 **통합자만.** 내 규칙은 `내폴더/CLAUDE.md`에 쓴다.
3. 그래도 뚫었으면 → `CHANGELOG-INBOX/`에 쪽지 남기고 **카톡으로 통보**한다.

## 공통 약속 (바꾸려면 고치기 전에 카톡)

폴더를 나눠도 이것만은 겹친다. 말 없이 바꾸면 팀 전체가 멈춘다.
출처는 `docs/exec-plans/active/plan.md`의 「모듈 계약」 절이고, 이 표가 그 요약이다.

| 약속 | 지금 값 | 만드는 쪽 | 쓰는 쪽 |
|------|---------|-----------|---------|
| 식당 한 곳의 모양 | `{id, name, category, sub_category, lat, lng, price_level, open_hours, closed_days, tags}` | A | B, C, D |
| 내 취향(Profile) 모양 | `{categoryWeights, storeWeights, dislikedSubCategories, visitHistory, worldcupDone}` | A | C, E |
| 하드필터 | `hardFilter(candidates, ctx)` → `(식당 & {estimated_minutes})[]` | B | F |
| 이동시간 추정 | `estimateMinutes(distanceKm, transport)` — `transport`는 `'walk'\|'bike'\|'car'` | B | C, D |
| 점수 계산 | `scoreCandidate(candidate, ctx)` → `{total, breakdown:[{label, value}]}` | C | D, F |
| 모드 이름 | `'hungry'` `'gourmet'` `'challenge'` (겁나배고픔/미식/도전) | C | B, D, F |
| 뽑기 | `rankAndPick(scored, k, rngSeed)` → `{picked, alternatives, top}` | D | F |
| 완화 제안 | `suggestRelaxation(ctx)` → `[{step, newCtx}]` — **편식은 절대 포함하지 않는다** | D | F |
| 사전 신호 | `applyPreSignal(profile, reason, target)` → `{profile, sessionEffects}` — `reason`은 `'too_far'\|'not_today'\|'ate_recently'` | E | F |
| 사후 신호 | `applyPostSignal(profile, storeId, category, feedback)` → **새 Profile** — `feedback`은 `'tasty'\|'bad'\|'wait_green'\|'wait_red'` | E | F |
| 월드컵 시드 | `seedFromWorldcup(profile, winnerCategories)` → **새 Profile** | E | F |
| 가게 가중치 범위 | 항상 `[-60, +60]` 클램프 | E | C |
| 점수에 쓰는 태그 | `해장`, `기름진` **둘뿐** | A | C |

**바꾸는 순서:** 카톡에 제안 → 관련 담당자 OK → 통합자가 이 표와 `plan.md` 갱신 → 배포판 반영 → 그다음에 코드 고침.

> **`taste/learning.js` 세 함수는 원본 profile 을 고치지 않는다.** 새 profile 을 만들어 돌려준다.
> 반환값을 안 받으면 학습이 통째로 사라진다 — 이게 제일 조용하게 터지는 버그다.
>
> ```js
> profile = applyPostSignal(profile, storeId, category, 'bad');   // ○ 받아서 덮어쓴다
> applyPostSignal(profile, storeId, category, 'bad');             // ✕ 아무 일도 안 일어난다
> ```
>
> `applyPreSignal` 만 `{profile, sessionEffects}` 를 준다. `sessionEffects` 는 저장하지 않고
> 이번 세션에서만 쓰는 값이다 — `maxMinutes` / `excludeCategory` / `excludeSubCategory` 중 하나와,
> 화면에 그대로 띄울 `message` 한 줄이 들어 있다.

## 절대 안 바뀌는 것 (스펙에서 온 제약)

완화·최적화·리팩터링 어떤 이유로도 아래를 무너뜨리지 않는다. 근거는 `docs/product-specs/신형진SPEC_압축.md`.

- 순서: **하드필터 → 점수 → top-5 정렬 → softmax 뽑기 → 점수 분해 설명**
- 점수는 **순위만 낮춘다.** 후보를 목록에서 없애는 것은 하드필터만 한다 (AC-16, AC-22)
- 편식(`dislikedSubCategories`)은 **어떤 완화로도 풀리지 않는다** (AC-16, AC-20)
- 이동시간은 **추정식**으로만 구한다. 추천 1회당 외부 API 호출 0회 (AC-26)
- 랜덤은 **시드 고정 RNG**만. `Math.random()` 금지 (9장 자동 테스트)

## 검증 명령 (통합자가 합칠 때마다 1번)

```
python -m http.server 8000
```

브라우저에서 `http://localhost:8000` 을 열고 콘솔에서:

```js
runSpecTests()
```

**합격선: `27/27 PASS`.** 아직 테스트가 없는 초반에는 "S0→S1→S2→S2b→S2→S3→S1 을 클릭만으로 끝까지" 가 검증이다.

> `file://` 로 열면 ES 모듈 import 가 막힌다. 반드시 정적 서버로 연다.
