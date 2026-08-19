# kakao/ — 카카오맵 API 연동 실험 (본선 파이프라인 미연결)

> **이 폴더는 6트랙(A~F) 소유권 지도 밖의 독립 실험이다.**
> `shared/pipeline.js`에 연결되어 있지 않고, `runSpecTests()`의 27개 AC와도 무관하다.
> 안정화되면 본선 대체 후보로 제안할 예정 — 그 전까지는 `restaurants/`·`travel/` 등
> 기존 파일을 읽기만 하고 절대 고치지 않는다.

## 이 폴더가 하는 일

카카오맵 JS SDK로 주변 음식점을 실시간 검색해서, 기존 `restaurants/data.js`의
Restaurant 모양과 호환되는 형태로 변환한다.

- `kakao/config.example.js` — 키 설정 템플릿 (커밋됨)
- `kakao/config.local.js` — 실제 JS 키 (`.gitignore` 처리, 커밋 금지)
- `kakao/places.js` — `kakao.maps.services.Places`로 검색 → Restaurant 호환 객체로 변환
- `kakao/demo.html` — 좌표·이동수단 입력 → 결과 목록 (거리순 정렬만, 평점 로직 없음)
- `kakao/tests.js` — 가벼운 스모크 체크 (본선 27 AC와 무관)

## 왜 REST API가 아니라 JS SDK인가

이 프로젝트는 번들러·백엔드가 없는 순수 정적 HTML이다. 카카오 REST API를
브라우저에서 직접 `fetch`로 부르면 Origin 제한에 걸리고 키가 소스에 그대로
노출된다. `kakao.maps.services.Places`는 SDK 안에 내장된 서비스라 브라우저에서
바로 쓸 수 있고, 키는 도메인 등록으로 제한된다.

**반드시 `http://localhost:8000`에서 열 것.** 카카오 개발자 콘솔의 "Web 플랫폼"에
이 도메인이 등록되어 있어야 SDK가 동작한다. 다른 포트로 열면
"등록되지 않은 도메인" 에러가 난다.

## 기존 Restaurant 계약과 다른 점 (안전 기본값)

카카오 API가 안 주는 필드는 아래처럼 채운다. 실사용 전환 시 사람이 다시 채워야 한다.

| 필드 | 기본값 | 이유 |
|---|---|---|
| `open_hours` | `[[0, 24]]` | 카카오가 영업시간을 안 줌 → "항상 영업"으로 안전 처리 |
| `closed_days` | `[]` | 위와 동일 |
| `tags` | `[]` | 해장/기름진 태그 없음 → Taste 점수 항목은 0 기여 (에러 아님) |
| `price_level` | `2` (고정) | 가격대 정보 없음 |

## 절대 하지 않는 것

- `restaurants/`, `travel/`, `score/`, `pick/`, `taste/`, `shared/`, 루트 파일 수정
- 추천 파이프라인(`shared/pipeline.js`)에 자동 연결 — 본선 대체는 팀 합의 후 별도 작업
- `config.local.js` 커밋
- 평점/리뷰 관련 로직 추가 (카카오 API가 데이터를 안 줌 — 이번 스파이크 범위 밖)

## 눈확인

`kakao/demo.html`을 `http://localhost:8000/kakao/demo.html`로 열고, 좌표를 넣으면
주변 음식점이 거리순으로 뜬다. SDK 로드 실패 시 에러 문구가, 결과 0건이면
"후보 0곳" 문구가 뜬다.
