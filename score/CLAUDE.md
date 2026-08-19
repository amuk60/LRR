# score/ — 점수 매기기 (트랙 C)

> 이 파일은 **트랙 C 담당자만** 고친다.
> `score/` 안의 파일을 Claude 가 읽을 때 자동으로 함께 읽힌다.

## 이 폴더가 하는 일

살아남은 후보 하나하나에 **점수와 그 이유**를 붙인다.

- `score/score.js` — 6항 점수 + 모드 프리셋 + 숙취 배수 + 점수 분해(breakdown)
- `score/demo.html` — 후보 1개 + 모드 셀렉트 + 숙취 토글 → 6개 항목 값과 총점
- `score/tests.js` — AC-07, 08, 09

## 내 규칙

- **점수는 순위만 낮춘다. 후보를 없애지 않는다.** 없애는 것은 `travel/` 의 하드필터만 한다.
  최근 방문 감점도 마찬가지 — 클램프 없이 총점만 내리고, 목록에는 남는다(AC-16, AC-22).
- 6항은 각각 **0~100 으로 정규화**한 뒤 모드 가중치를 곱한다: Taste · Time · Quality · Diversity · Novelty · Price
- 숙취 배수는 태그로만 정한다: `해장` ×1.5, `기름진` ×0.6, 그 외 ×1.0. **태그는 이 둘뿐이다.**
- 모드 이름은 `'hungry'` `'gourmet'` `'challenge'` 세 개로 고정(겁나배고픔/미식/도전).

### breakdown 규칙 (AC-05/06 의 핵심 — 여기가 제일 자주 깨진다)

- 각 가중항에 **모드 가중치와 숙취 배수를 곱한 값**을 라인 하나로 만든다.
- **모드 가중치가 0 인 항은 breakdown 에서 아예 뺀다.** (예: `겁나배고픔` 모드의 Novelty)
  0 인 항을 `0` 으로 표시하면 AC-06 의 라벨-실제항 매칭이 깨진다.
- 최근 방문 감점은 **마지막에 별도 음수 라인**으로 붙인다.
- **`breakdown` 의 합은 언제나 `total` 과 같아야 한다.** 반올림 때문에 어긋나면 **마지막 항에서만** 보정한다. 항마다 반올림하면 합이 안 맞는다.

## 통합자에게 (`shared/pipeline.js`, `shared/tests.js`)

`score/score.js` 가 내보내는 것:

```js
MODE_PRESETS                          // 모드 3종. rank.js 가 쓸 temp 가 여기 있다
scoreCandidate(candidate, ctx)        // 후보 1개 -> { total, breakdown }
scoreAll(candidates, filterCtx, state) // 후보 전체 -> 후보+점수 합친 배열  ← 파이프라인 입구
SCORE_LABELS                          // breakdown 라벨 이름표
hangoverMultiplier(candidate, on)     // 숙취 배수만 따로 볼 때
```

**파이프라인은 `scoreAll` 하나만 부르면 된다.** 정렬·뽑기는 하지 않는다.

```js
const survivors = hardFilter(getAllRestaurants(), ctx);
const scored = scoreAll(survivors, ctx, { profile: loadProfile(), hangover });
const { picked, alternatives, top } = rankAndPick(scored, 5, seed);
```

세 번째 인자를 빠뜨리지 마라. `FilterCtx` 에는 `profile` 도 `hangover` 도 없어서,
그냥 넘기면 **에러 없이** 학습과 숙취가 죽는다 (숙취 ON/OFF 순위가 똑같아지고 AC-08 이 깨진다).
빠지면 콘솔에 경고가 한 번 뜬다.

`shared/tests.js` 집계는 이것만 가져가면 된다:

```js
import { SCORE_AC_TESTS } from '../score/tests.js';   // AC-07, 08, 09 세 개
// 각 원소: { id, name, run() -> { pass, detail } }
```

`SCORE_SELF_CHECKS` 는 내 폴더 불변식이라 **27개 집계에 넣지 않는다.**

## 내가 부르기만 하는 것 (남의 것)

```js
estimateMinutes(km, transport)   // travel/distance.js — Time 항 계산에 쓴다
clamp(w)                         // taste/learning.js  — 가중치는 항상 [-60,+60]
```

`loadProfile()` 이 주는 `categoryWeights` / `storeWeights` 를 읽어 Taste 항을 만든다.
이 값들의 **크기를 내가 조정하지 않는다** — 학습 크기는 `taste/` 소유다.

## 눈확인

모드를 바꾸면 총점과 항목별 숫자가 **다시 계산되어** 바뀌어야 한다.
숙취 ON + `해장` 태그면 총점이 오르고, `기름진` 이면 내려가야 한다(AC-08).
최근 방문을 체크하면 그 후보가 **목록에서 사라지지 않고 순위만** 내려가야 한다.

## 경계

- 고쳐도 되는 곳: `score/` 안쪽 전부
- 읽어도 되는 곳: 전부
- **고치면 안 되는 곳**: `restaurants/`, `travel/`, `pick/`, `taste/`, `shared/`, 루트 `index.html`·`styles.css`·`CLAUDE.md`·`OWNERS.md`
