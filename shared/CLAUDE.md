# shared/ — 화면과 조립 (트랙 F · 통합자)

> 이 파일은 **통합자만** 고친다.
> `shared/` 안의 파일을 Claude 가 읽을 때 자동으로 함께 읽힌다.

## 이 폴더가 하는 일

다섯 폴더가 만든 부품을 **엮고, 화면에 띄우고, 합쳐서 검증한다.**

- `shared/pipeline.js` — `recommend()` 한 번에 추천까지
- `shared/ui/app.js` — 화면 라우터 + 전역 상태 (S0→S1→S2→{S2b,S3})
- `shared/ui/s0-worldcup.js` `s1-input.js` `s2-result.js` `s2b-reject.js` `s3-feedback.js`
- `shared/tests.js` — 다섯 폴더의 `tests.js` 를 import 해서 `runSpecTests()` 하나로 합친다
- 루트 `index.html` `styles.css` — 진입점과 공통 스타일도 통합자 소유다

## 내 규칙

- **파이프라인 순서를 바꾸지 않는다.** 이 순서가 여러 인수기준의 전제다:

  ```
  하드필터 → 점수 → top-5 정렬 → softmax 뽑기 → 점수 분해 설명
  ```

  하드필터는 후보를 **없애고**, 점수는 순위만 **낮춘다.** 이 둘을 한 단계로 합치면 AC-16/22 가 깨진다.
- **`shared/tests.js` 는 집계만 한다.** AC 를 여기에 직접 쓰지 않는다 — 각 AC 는 그 로직을 만든 폴더의 `tests.js` 에 있다. 여기서 쓰는 것은 AC-21, AC-23 과 골든케이스 6개뿐이다.
- 5개 폴더의 함수는 **부르기만** 한다. 동작이 이상하면 고쳐 주지 말고 **담당자를 부른다.** 대신 고치면 담당자는 다음 판에서 또 같은 실수를 한다.
- 위치 권한을 거부해도 **크래시 없이** 수동 위치 선택으로 넘어가야 한다(AC-23).

## 통합자의 일

- **코딩 몫을 적게 잡는다.** 합치는 게 곧 내 태스크다.
- 내 `deny` 는 거의 없다 → 대신 `owner-guard` 훅이 **내 모든 수정을 `CHANGELOG-INBOX/` 에 기록**한다. 그게 곧 통합 리포트이고, 3일차 발표의 증거다. **지우지 않는다.**
  (`.claude/hooks/owner-guard.py` 의 `MY_FOLDER` 를 `"*"` 로 둔다.)
- 합칠 때마다 **`OWNERS.md` 의 검증 명령을 1번** 돌린다. 실패하면 **배포하지 않는다** — 깨진 판을 뿌리면 팀 전체가 멈춘다.
- 통과하면 `SYNC-LOG.md` 에 한 줄, `VERSION.txt` 를 올린다.
- 공통 약속이 바뀌면 `OWNERS.md` 표와 `docs/exec-plans/active/plan.md` 의 「모듈 계약」을 **둘 다** 갱신한다.

## 내가 부르는 것 (전부 남의 것)

```js
getAllRestaurants()                          // restaurants/data.js
loadProfile() saveProfile() resetAll() injectPersona()   // restaurants/storage.js
hardFilter(candidates, ctx)                  // travel/filters.js
scoreCandidate(candidate, ctx)               // score/score.js
rankAndPick(scored, k, seed) suggestRelaxation(ctx)      // pick/rank.js
applyPreSignal() applyPostSignal() seedFromWorldcup()    // taste/learning.js
```

## 눈확인

새로고침 없이 **S0→S1→S2→S2b→S2→S3→S1** 이 마우스 클릭만으로 끝까지 돌아야 한다.
콘솔에서 `runSpecTests()` 가 **`27/27 PASS`**.

## 경계

- 고쳐도 되는 곳: `shared/` 안쪽 전부, 루트 `index.html`·`styles.css`, `SYNC-LOG.md`, `VERSION.txt`
- 물어보고 고치는 곳: 루트 `CLAUDE.md`, `OWNERS.md` (통합자 권한이지만 팀 합의 사항이라 `ask`)
- **고치면 안 되는 곳**: 다른 사람의 5개 폴더 — 급하면 고치되 **쪽지를 남기고 카톡으로 알린다**
