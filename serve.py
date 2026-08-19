#!/usr/bin/env python3
"""serve.py — 정적 서버 + OpenAI 태깅 프록시 (트랙 F · 통합자)

`python -m http.server 8000` 을 대신한다. 하는 일이 하나 더 있다:

    POST /api/tag   →  OpenAI 로 넘겨서 식당 태그(해장·기름진)를 받아 온다

**왜 프록시인가.** 이 앱은 번들러도 백엔드도 없는 정적 페이지라 브라우저 JS 가
환경변수를 읽을 수 없다. 그렇다고 OpenAI 키를 kakao/config.local.js 처럼
클라이언트 파일에 두면 devtools·네트워크탭에 그대로 보인다 — 카카오 JS 키는
도메인 제한이 걸리지만 OpenAI 키는 **과금 자격증명**이라 위험이 다르다.
그래서 키는 이 프로세스 안에만 두고, 브라우저에는 결과 태그만 내려보낸다.

의존성 0개 — 표준 라이브러리만 쓴다.

실행:
    python serve.py            # 8000 포트
    python serve.py 8080       # 포트 지정

키는 환경변수에서 읽는다:
    OPENAI_API_KEY   (없으면 태깅만 비활성. 앱은 그대로 돈다)
    OPENAI_MODEL     (기본 gpt-5-nano — 가장 저렴한 모델)
"""

import json
import os
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

# GPT-5 계열 네이티브인 Responses API 를 쓴다. chat/completions 는 gpt-5-nano 의
# reasoning_effort 를 **조용히 무시**해서(실측: none/minimal 모두 추론 토큰 900개대)
# 출력 토큰이 3배 넘게 나오고 응답도 2배 느렸다.
OPENAI_URL = "https://api.openai.com/v1/responses"

# gpt-5-nano: $0.05/1M input, $0.40/1M output — OpenAI 최저가.
DEFAULT_MODEL = os.environ.get("OPENAI_MODEL", "gpt-5-nano")

# gpt-5-nano 가 받는 값은 minimal|low|medium|high 뿐이다('none' 은 400).
# minimal 은 실측에서 목록 4곳 중 2곳을 **빠뜨렸다** — 분류를 끝까지 안 한다.
# low 가 정확도와 비용이 만나는 지점이다(4곳 3.4초 · 출력 297토큰).
REASONING_EFFORT = "low"

# 한 요청에 넣는 개수. 목록이 길면 모델이 뒤쪽을 빠뜨리기 시작하므로 잘라서
# 여러 요청을 **동시에** 보낸다 — 정확도(짧은 응답)와 속도(병렬)를 같이 얻는다.
CHUNK_SIZE = 15
MAX_PARALLEL = 4

MAX_PLACES = 60          # 카카오가 최대 45곳이라 넉넉하다.
OPENAI_TIMEOUT_S = 30

# 점수에 쓰이는 태그는 이 둘뿐이다(OWNERS.md 「공통 약속」).
# 여기서 다른 태그를 만들어 봤자 score/ 가 안 본다.
SYSTEM_PROMPT = """\
너는 한국 음식점을 두 가지 태그로 분류한다. 반드시 JSON 만 출력한다.

태그는 정확히 이 둘만 쓴다:
- "해장": 술 마신 다음날 먹기 좋은 곳. 국물·탕·해장국·순대국·콩나물국밥·짬뽕처럼
  뜨끈한 국물이 있거나 속을 풀어 주는 음식.
- "기름진": 튀김·구이·볶음처럼 기름이 많은 음식. 치킨·삼겹살·곱창·탕수육·피자·햄버거 등.

둘 다 해당하면 둘 다, 아무것도 아니면 빈 배열.
카페·디저트·술집처럼 점심 식사로 보기 어려운 곳도 태그는 규칙대로만 판단한다.

출력 형식 (다른 키는 넣지 않는다). 반드시 JSON 으로만 답한다:
{"tags": {"<받은 id>": ["해장"], "<받은 id>": ["기름진","해장"], "<받은 id>": []}}
받은 모든 id 를 하나도 빠뜨리지 말고 넣는다."""

ALLOWED_TAGS = {"해장", "기름진"}


def _extract_text(payload):
    """Responses API 응답에서 output_text 를 뽑는다."""
    for item in payload.get("output", []):
        for part in item.get("content") or []:
            if part.get("type") == "output_text":
                return part.get("text", "")
    return ""


def _tag_chunk(places, api_key, model):
    """한 묶음을 OpenAI 에 물어본다. 실패하면 예외를 던진다."""
    listing = "\n".join(
        "{}\t{}\t{}\t{}".format(
            p.get("id", ""), p.get("name", ""), p.get("category", ""), p.get("sub_category", "")
        )
        for p in places
    )

    body = json.dumps({
        "model": model,
        "instructions": SYSTEM_PROMPT,
        # "json" 이라는 낱말이 input 에 없으면 Responses API 가 json_object 를 거부한다.
        "input": "아래 목록을 분류해서 JSON 으로 답해라.\nid\t이름\t카테고리\t세부분류\n" + listing,
        "reasoning": {"effort": REASONING_EFFORT},
        "text": {"format": {"type": "json_object"}},
    }).encode("utf-8")

    request = urllib.request.Request(
        OPENAI_URL,
        data=body,
        headers={
            "Authorization": "Bearer {}".format(api_key),
            "Content-Type": "application/json",
        },
        method="POST",
    )

    with urllib.request.urlopen(request, timeout=OPENAI_TIMEOUT_S) as response:
        payload = json.loads(response.read().decode("utf-8"))

    tags = json.loads(_extract_text(payload) or "{}").get("tags", {})

    # 모델이 뭘 돌려주든 여기서 좁힌다. 엉뚱한 태그가 score/ 로 새어 나가면
    # "점수에 쓰는 태그는 해장·기름진 둘뿐"이라는 공통 약속이 깨진다.
    # 모델이 빠뜨린 id 는 빈 배열이 된다 — 태그가 없는 것과 같아서 점수에 0 기여다.
    cleaned = {}
    for place in places:
        place_id = str(place.get("id", ""))
        raw = tags.get(place_id, [])
        if not isinstance(raw, list):
            raw = []
        cleaned[place_id] = [t for t in raw if t in ALLOWED_TAGS]

    return cleaned, payload.get("usage", {})


def call_openai(places, api_key, model):
    """전체 목록을 묶음으로 잘라 동시에 물어보고 합친다."""
    chunks = [places[i:i + CHUNK_SIZE] for i in range(0, len(places), CHUNK_SIZE)]

    with ThreadPoolExecutor(max_workers=MAX_PARALLEL) as pool:
        results = list(pool.map(lambda c: _tag_chunk(c, api_key, model), chunks))

    tags = {}
    totals = {"input_tokens": 0, "output_tokens": 0}
    for chunk_tags, usage in results:
        tags.update(chunk_tags)
        totals["input_tokens"] += usage.get("input_tokens", 0)
        totals["output_tokens"] += usage.get("output_tokens", 0)

    totals["requests"] = len(chunks)
    return tags, totals


class Handler(SimpleHTTPRequestHandler):
    def _send_json(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path.rstrip("/") != "/api/tag":
            self._send_json(404, {"error": "그런 경로는 없어요"})
            return

        api_key = os.environ.get("OPENAI_API_KEY", "").strip()
        if not api_key:
            # 키가 없어도 서버는 죽지 않는다. 앱은 태그 없이 그대로 돌아야 한다.
            self._send_json(503, {"error": "OPENAI_API_KEY 환경변수가 없어요"})
            return

        try:
            length = int(self.headers.get("Content-Length") or 0)
            places = json.loads(self.rfile.read(length).decode("utf-8")).get("places", [])
        except (ValueError, json.JSONDecodeError):
            self._send_json(400, {"error": "요청 본문이 JSON 이 아니에요"})
            return

        if not isinstance(places, list) or not places:
            self._send_json(400, {"error": "places 가 비어 있어요"})
            return
        places = places[:MAX_PLACES]

        try:
            tags, usage = call_openai(places, api_key, DEFAULT_MODEL)
        except urllib.error.HTTPError as error:
            detail = error.read().decode("utf-8", "replace")[:400]
            sys.stderr.write("[api/tag] OpenAI {}: {}\n".format(error.code, detail))
            self._send_json(502, {"error": "OpenAI {} — {}".format(error.code, detail)})
            return
        except Exception as error:                                  # noqa: BLE001
            sys.stderr.write("[api/tag] 실패: {}\n".format(error))
            self._send_json(502, {"error": "OpenAI 호출 실패: {}".format(error)})
            return

        tagged = sum(1 for v in tags.values() if v)
        sys.stderr.write(
            "[api/tag] {}곳 → 태그 {}곳 · {}회 요청 · model={} · tokens in/out {}/{}\n".format(
                len(places), tagged, usage.get("requests", "?"), DEFAULT_MODEL,
                usage.get("input_tokens", "?"), usage.get("output_tokens", "?"),
            )
        )
        self._send_json(200, {"tags": tags, "model": DEFAULT_MODEL, "usage": usage})

    def end_headers(self):
        # 개발용 서버다. 고친 파일이 바로 반영되지 않으면 디버깅이 지옥이 된다.
        self.send_header("Cache-Control", "no-store")
        SimpleHTTPRequestHandler.end_headers(self)

    def log_message(self, fmt, *args):
        # 정적 파일 요청 로그는 접는다. /api/tag 로그만 stderr 로 남긴다.
        pass


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    root = os.path.dirname(os.path.abspath(__file__))

    has_key = bool(os.environ.get("OPENAI_API_KEY", "").strip())
    print("오디 개발 서버 → http://localhost:{}".format(port))
    print("  정적 파일: {}".format(root))
    print("  태깅(/api/tag): {}".format(
        "켜짐 · model={}".format(DEFAULT_MODEL) if has_key
        else "꺼짐 (OPENAI_API_KEY 환경변수 없음 — 앱은 그대로 돕니다)"
    ))
    print("  종료: Ctrl+C")

    server = ThreadingHTTPServer(("", port), partial(Handler, directory=root))
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n종료합니다.")
        server.server_close()


if __name__ == "__main__":
    main()
