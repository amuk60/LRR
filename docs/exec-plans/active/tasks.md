# 점메추 엔진 작업 체크리스트 (tasks.md)

> `plan.md`의 세부 실행판. 각 체크박스는 2~10분 단위 작업.
> 체크 후에는 반드시 "눈확인" 문구대로 화면/콘솔에서 확인한다.
>
> **이 파일은 전원이 함께 고친다** — 단, **자기 트랙 칸만** 체크한다.
> 담당자 이름의 정본은 루트 `OWNERS.md` 이고, 아래 표는 그 사본이다.

## 담당자 · 담당 폴더

| 트랙 | 폴더 | 담당 영역 | 담당자 |
|---|---|---|---|
| A | `restaurants/` | 데이터 · 저장소 | ______ |
| B | `travel/` | 필터 · 거리추정 | ______ |
| C | `score/` | 점수 엔진 | ______ |
| D | `pick/` | 순위 · 설명 · 선택 | ______ |
| E | `taste/` | 학습 · 콜드스타트 | ______ |
| F | `shared/` + 루트 `index.html`·`styles.css` | UI · 통합 총괄 (통합자) | 신우철 |

**내 폴더 밖은 읽기만 한다.** 고칠 게 있으면 카톡으로 담당자에게 부탁한다.
작업 시작 전에 `OWNERS.md` 와 `<내폴더>/CLAUDE.md` 를 읽는다.

---

## Phase 0 — 계약 확정 (담당: F, 전원 확인) — 블로킹, 20분 내 종료

- [ ] `restaurants/data.js` 스텁 생성 (`getAllRestaurants()`만 시그니처, `throw new Error('not implemented')`)
- [ ] `restaurants/storage.js` 스텁 생성 (`loadProfile/saveProfile/resetAll/injectPersona`)
- [ ] `travel/distance.js` 스텁 생성 (`haversineKm/estimateMinutes`)
- [ ] `travel/filters.js` 스텁 생성 (`hardFilter`)
- [ ] `score/score.js` 스텁 생성 (`MODE_PRESETS`, `scoreCandidate`)
- [ ] `pick/rank.js` 스텁 생성 (`rankAndPick`, `suggestRelaxation`)
- [ ] `taste/learning.js` 스텁 생성 (`applyPreSignal/applyPostSignal/seedFromWorldcup/clamp`)
- [ ] 7개 스텁 파일을 커밋(또는 ZIP 배포) — 통합자가 `VERSION.txt`를 `v1`로 올린다
- [ ] 각자 `.claude/settings-examples/`에서 **자기 트랙 파일**을 `.claude/settings.local.json`으로 복사하고, `.claude/hooks/owner-guard.py`의 `MY_FOLDER`·`MY_NAME`을 자기 것으로 고친다
- [ ] **눈확인**: `/permissions`에 내 deny 규칙이 보이고, 남의 폴더 파일을 고쳐 달라고 하면 실제로 막힌다
- [ ] **눈확인**: 각 담당자가 자기 스텁을 브라우저 콘솔에서 `import()` 했을 때 함수 이름이 정확히 뜬다

→ 이후 A~F 전부 동시 시작 가능.

---

## Track A — 데이터 · 저장소

- [ ] A1. `restaurants/data.js`에 실제 학교 주변 식당 8곳 작성 (담당자 몫, 6명×8곳=48곳 중 자기 분량) — id/name/category/sub_category/lat/lng/price_level/open_hours/closed_days/tags 전부 채움
- [ ] A2. 다른 5명의 8곳씩을 취합해 `restaurants/data.js`에 48곳 완성 (양고기 최소 2곳, 해장 태그 3곳↑, 기름진 태그 3곳↑ 픽스처 조건 확인)
- [ ] A3. `restaurants/demo.html` 작성 — 48곳을 표로 렌더
- [ ] **눈확인**: 표에 48행이 뜨고 각 컬럼 값이 비어있지 않다
- [ ] A4. `restaurants/storage.js`에 `loadProfile/saveProfile` 구현 (localStorage key 하나로 JSON 직렬화)
- [ ] A5. `resetAll()` 구현 — 전체 초기화 시 가중치/이력 0/빈 배열
- [ ] A6. `injectPersona(count)` 구현 — 0/5/20회 페르소나(방문+피드백 이력 더미 주입, 🤮 비율 포함)
- [ ] A7. `restaurants/demo.html`에 [저장][불러오기][초기화][페르소나 5][페르소나 20] 버튼 추가
- [ ] **눈확인**: 저장 후 새로고침해도 값 유지, 초기화 누르면 0/빈 배열로 리셋, 페르소나 20 누르면 방문이력 20개 로그
- [ ] A8. `restaurants/tests.js`에 AC-24(😋 후 새로고침 동일), AC-25(초기화 후 새로고침 0/빈배열), AC-26(추천 1회당 장소검색≤1/길찾기0 — 목데이터라 자동 만족, 주석으로 명시), AC-27(48곳 기준 300ms 미만 — 실제 측정 코드) 작성

---

## Track B — 필터 · 거리추정

- [ ] B1. `travel/distance.js`에 `haversineKm` 구현
- [ ] B2. `TRANSPORT_PARAMS` 테이블 작성 (도보 λ1.25/4.5km/h/+0분, 자전거 λ1.30/15km/h/+1분, 자차 λ1.40/22km/h/+5분)
- [ ] B3. `estimateMinutes` 구현
- [ ] B4. `travel/demo.html` — 좌표 2개 입력 + 이동수단 선택 → 분 단위 출력
- [ ] **눈확인**: 도보/자전거/자차 바꾸면 분 단위 숫자가 달라진다
- [ ] B5. `travel/filters.js`에 영업시간(`open_hours`+`closed_days`) 판정 함수 작성
- [ ] B6. 편식(`dislikedSubCategories`) hard filter 적용
- [ ] B7. 최대 이동시간 hard filter 적용 (estimateMinutes 사용, 초과 시 제거)
- [ ] B8. 세션 거부(카테고리/서브카테고리) + [닫혀있어요] 세션 필터 적용
- [ ] B9. `도전` 모드 최근 7일 방문 제외 적용
- [ ] B10. `travel/demo.html` — 이동수단/최대분/편식 텍스트박스/모드 셀렉트 → 통과 후보 수 + 목록
- [ ] **눈확인**: 편식 단어 입력 시 해당 서브카테고리 즉시 0개, 최대분 낮추면 후보 수 감소
- [ ] B11. `travel/tests.js`에 AC-01(편식 0개), AC-02(모든 후보 ≤설정분), AC-03(영업외 0개), AC-04(도전+최근7일 0개), AC-09(겁나배고픔 평균이동시간<미식) 작성

---

## Track C — 점수 엔진

- [x] C1. `score/score.js`에 6항(Taste/Time/Quality/Diversity/Novelty/Price) 각각 0~100 정규화 함수 작성 (더미 profile/candidate로 우선 테스트)
- [x] C2. `MODE_PRESETS` 3종 테이블 작성 (겁나배고픔/미식/도전 — Taste/Time/Quality/Diversity/Novelty/Price/temp/기본한도/최근방문정책)
- [x] C3. 숙취 배수(`Hangover`) 적용 — `해장`×1.5, `기름진`×0.6, 그 외×1.0
- [x] C4. 6항 가중합에 Hangover 곱 → breakdown 라인 생성 (가중치 0인 항은 breakdown에서 제외)
- [x] C5. `score/demo.html` — 후보 1개 + 모드 셀렉트 + 숙취 토글 → 6개 항목 값 + 총점 표시
- [x] **눈확인**: 모드 바꾸면 총점과 항목별 숫자가 재계산되어 바뀐다, 숙취 ON+해장태그면 총점 상승
- [x] C6. Recent(최근 N일 감점) 항 추가 — breakdown 마지막 줄, 클램프 없이 총점만 하락(제거 아님)
- [x] **눈확인**: 최근 방문 체크 시 그 후보가 목록에서 사라지지 않고 순위만 내려간다
- [x] C7. `score/tests.js`에 AC-07(모드별 1순위 집합 차이), AC-08(숙취 ON시 해장↑기름진↓) 작성
- [x] C8. `score/tests.js`에 AC-09(한도 30분 고정 시 겁나배고픔 상위5 평균 이동시간 < 미식) 작성 — plan.md 76행(C)과 152행(B)이 어긋나 팀에서 C로 확정

---

## Track D — 순위 · 설명 · 선택

- [x] D1. 시드 고정 의사난수(mulberry32 등) 유틸 작성
- [x] D2. `rankAndPick`에서 top-K(5) 정렬 구현
- [x] D3. softmax 확률 추출(temp 파라미터 사용) 구현 — 시드 RNG로 결정론적
- [x] D4. 대안 2곳(1순위 제외 상위) 반환 구현
- [x] D5. `pick/demo.html` — 임의 점수 리스트 30회 반복 실행 → 1순위 출현 분포 로그
- [ ] **눈확인**: 30회 로그에 1순위가 3종 이상 나오고 최다 출현 비율이 0.6 이하
- [x] D6. breakdown 카드 렌더 (score.js가 준 breakdown을 그대로 표시, 합계 계산해서 total과 대조 로그)
- [ ] **눈확인**: 카드에 부호·정수 항목 3개 이상, 합계가 총점과 ±1 이내
- [x] D7. `suggestRelaxation(ctx)` 구현 — ①최대이동시간+10분 ②가격대 해제 ③세션거부 해제 순, **편식은 절대 포함하지 않음**
- [x] D8. `pick/demo.html`에 조건 극단으로 좁혀 후보 0개 만드는 버튼 추가 → 완화안 순차 표시 + 대안 2곳
- [ ] **눈확인**: 후보 0개 상태에서 완화 단계 문구 + 대안 2곳이 뜬다
- [x] D9. `pick/tests.js`에 AC-05(breakdown 합=총점), AC-06(라벨-실제항 매칭), AC-10(30회 1순위 3종↑·최다비율≤0.6), AC-20(0개시 완화+대안2곳, 편식 제외), AC-22(20회 페르소나에도 후보 1곳↑) 작성

---

## Track E — 학습 · 콜드스타트

- [ ] E1. `applyPreSignal` 구현 — "너무 멀어"(세션 최대이동시간 ×0.7), "안 당겨"(카테고리 −6, 서브카테고리 세션 제외), "최근에 먹었어"(카테고리 −8, 카테고리 세션 제외)
- [ ] E2. `applyPostSignal` 구현 — 😋(가게+12/카테고리+4), 🤮(가게−20/카테고리−5), 🟢(가게+5), 🔴(가게−8)
- [ ] E3. `clamp` 적용 — 가게 가중치 항상 [-60,+60]
- [ ] E4. `taste/demo.html` — 더미 profile + 버튼(너무멀어/안당겨/최근먹음/😋/🤮/🟢/🔴) → 갱신 전후 가중치 diff 로그
- [ ] **눈확인**: 같은 가게 🤮 3회 누르면 가중치가 -60에서 더 안 내려간다(클램프 확인), "안 당겨" 1회 변화량 절댓값 < 🤮 1회 변화량 절댓값
- [ ] E5. `seedFromWorldcup(profile, winnerCategories)` 구현 — 승자 카테고리 Taste 가중치 0→양수
- [ ] E6. 월드컵 생략자 대응 — "안 당겨" 거부가 이미 E1에서 카테고리 가중치를 음수로 만드므로 별도 카운터 불필요함을 데모로 증명 (서로 다른 카테고리 3개에 1회씩 누르면 3개 다 음수)
- [ ] **눈확인**: 월드컵 완료 시 승자 카테고리 가중치 0→양수 로그, 생략자가 다른 카테고리 3곳에 "안 당겨" 각 1회 누르면 3곳 모두 음수 로그
- [ ] E7. 콜드스타트 fallback 확인 — 학습 0건+월드컵 미실시 상태에서 `score/score.js`의 Quality 가중치가 0이어도 Time+Diversity만으로 점수가 나와 추천이 0개가 되지 않음을 데모로 확인
- [ ] E8. `taste/tests.js`에 AC-11(콜드스타트 1곳↑ 반환), AC-12(월드컵 후 0→양수), AC-13(생략+안당겨3회 후 0→음수), AC-14(🤮 1회 후 총점 하락), AC-15(🤮 3회 후 top5서 사라짐 — 실제로는 score 하락으로 자연히 순위 밀림, pipeline과 함께 검증), AC-17(안당겨 후 sub_category 0개+사유 1줄↑), AC-18(너무멀어 후 최대이동시간 70%±1분), AC-19(안당겨 변화량<🤮 변화량) 작성

---

## Track F — UI · 라우팅 · 통합 총괄 (HJ)

- [x] F1. 루트 `index.html` 뼈대 + `styles.css` 기본 레이아웃
- [x] F2. `shared/ui/app.js` 라우터(화면 전환 상태머신: S0→S1→S2→{S2b,S3}) — 로직 없이 더미 데이터로 화면만 넘어가게
- [x] F3. S0 월드컵 정적 마크업 (8강 카드, 3라운드, 건너뛰기 버튼)
- [x] F4. S1 상태입력 정적 마크업 (모드 3버튼/숙취 토글/이동수단 3버튼/최대이동시간 슬라이더/고급필터 접힘)
- [x] F5. S2 결과 정적 마크업 (추천1곳 카드/점수분해 리스트 자리/대안2곳/버튼 3개)
- [x] F6. S2b 거부이유 정적 마크업 (3버튼)
- [x] F7. S3 방문후 피드백 정적 마크업 (😋🤮/🟢🔴)
- [x] **눈확인 (Phase 1 종료 기준)**: 더미 데이터로 S0→S1→S2→S2b→S2→S3→S1이 클릭만으로 끝까지 넘어간다
- [x] F8. (Phase 3 이후) `shared/pipeline.js`의 `recommend()`를 S1 "골라줘" 버튼에 연결
- [x] **눈확인**: 실제 48곳 기준 진짜 추천 카드가 뜬다
- [x] F9. S2 "이건 싫어" → S2b → `learning.applyPreSignal` 호출 → 즉시 재추천 + "무엇이 바뀌었는지" 1줄 문구
- [x] F10. S2 "여기 갈래" → S3 → `learning.applyPostSignal` 호출 → 갱신된 가중치/순위 변화 표시 → S1로 복귀
- [x] F11. S2 "닫혀있어요" → 세션 hard filter에 즉시 편입 + 재추천
- [x] F12. S0 월드컵 완료 시 `learning.seedFromWorldcup` 호출, 건너뛰기 시 미실시 상태로 S1 진입
- [x] F13. [전체 초기화] 버튼(S1 상시 노출) + 페르소나 강제 주입 버튼(0/5/20) 연결
- [x] **눈확인 (Phase 5 종료 기준)**: 전체 플로우가 실제 로직으로 새로고침 없이 끝까지 돈다
- [x] F14. 위치 권한 거부 시 수동 위치 선택 폴백 UI
- [x] **눈확인**: 위치 권한 거부해도 크래시 없이 수동 선택 화면으로 전환
- [x] F15. `shared/tests.js`에 AC-21([닫혀있어요] 클릭 후 세션 내 0회 등장), AC-23(위치권한거부 시 크래시 없음) 작성
- [x] F16. 골든 케이스 6개 대조표 작성 (겁나배고픔·도보·10분 / 미식·자차·30분 / 위+숙취ON / 도전·자차·30분 / 편식=해산물·미식 / 위 결과에 "너무 멀어" 거부) — 기대 결과 미리 적고 실제 결과와 대조

---

## Phase 2~4 — 통합 (선행 트랙 완료 후, 담당 겹쳐서 진행)

- [ ] 통1. (B+A) `travel/demo.html`을 실제 `restaurants/data.js`+`restaurants/storage.js`로 교체 — 담당 B
- [ ] **눈확인**: 실데이터 48곳 기준 필터 정상 작동
- [x] 통2. (B+C+D) `shared/pipeline.js` 작성: hardFilter → scoreCandidate(각 후보) → rankAndPick → 결과 반환 — 담당 D → **F가 작성**(shared/ 는 F 소유)
- [ ] **눈확인**: `pick/demo.html`이 `shared/pipeline.js` 하나 호출로 추천+점수분해+대안까지 뜬다
- [x] 통3. (A+E) `taste/learning.js` 갱신 결과를 `storage.saveProfile`에 반영 — 담당 E
- [ ] **눈확인**: `taste/demo.html`에서 피드백 후 `pipeline.recommend()` 재호출 시 반영됨

## Phase 6 — 자동 테스트 통합

- [x] `shared/tests.js`가 5개 폴더의 `tests.js`를 import 해 `runSpecTests()` 하나로 실행 (담당: F)
- [x] 9장 픽스처 조건 사전 점검 (양고기2/해장3/기름진3/필터통과5↑/거부카테고리목데이터2/페르소나20에🤮5건↑) — 미충족시 FAIL 처리
- [x] **눈확인**: 콘솔에 `27/27 PASS`

## Phase 7 — 캘리브레이션

- [ ] 가까움/중간/먼 식당 3곳 실측 도보 이동시간 기록
- [ ] `travel/distance.js` 추정치와 오차표 작성, ±20% 벗어나면 λ 보정
- [ ] **눈확인**: 오차표 완성, 발표 슬라이드용 캡처

## Phase 8 — 예외처리 통합 점검

- [x] 새로고침 학습소실 안 됨 확인
- [x] 닫힌 곳 추천 시 [닫혀있어요]로 즉시 세션 제외 확인
- [x] 후보 0개 시 완화제안+대안2곳 확인
- [x] 20회 🤮 페르소나에도 후보 1곳↑ 확인 (학습 붕괴 방어)
- [x] 위치 권한 거부 시 수동 선택 폴백 확인

## Phase 9 — 발표 리허설

- [ ] [전체 초기화] → 페르소나 강제 주입 → S1 기본값(겁나배고픔/도보/10분) 확인 → 1회 시연 → 재초기화·재주입
- [ ] 10장 한계 3개(이동시간 추정치/자체피드백만/1인검증) 발표 멘트 준비 — 코드 아님, 발표자료 항목
