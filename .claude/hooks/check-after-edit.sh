#!/bin/bash
# PostToolUse 훅: 파일 수정 직후 자동 문법 검사.
#
#   exit 0 = 통과
#   exit 2 = 실패 (stderr 가 Claude 에게 피드백으로 전달되어, Claude 가 스스로 고친다)
#
# 이 프로젝트는 번들러가 없어서 문법 오류가 나도 "브라우저에서 열기 전까지" 안 보인다.
# 그래서 저장 즉시 여기서 잡는다. 검사만 하고 실행은 하지 않으므로 빠르다(수십 ms).
#
# 주의: Windows 에서 python3 은 스토어 스텁이라 동작하지 않는다. python 을 쓴다.
# 주의: stdin/stdout 을 UTF-8 로 못 박아야 한다. 기본값 cp949 로 읽으면
#       경로의 한글("바탕 화면", "작업")이 깨져서 [ -f "$FILE" ] 이 항상 실패하고,
#       이 훅이 조용히 exit 0 으로 빠져나간다 (검사를 아예 안 한다).

INPUT=$(cat)  # Claude 가 보낸 JSON (tool_name, tool_input 등)
FILE=$(printf '%s' "$INPUT" | python -c "import sys,json; sys.stdin.reconfigure(encoding='utf-8'); sys.stdout.reconfigure(encoding='utf-8'); print(json.load(sys.stdin).get('tool_input',{}).get('file_path',''))" 2>/dev/null)

[ -z "$FILE" ] && exit 0
[ -f "$FILE" ] || exit 0

case "$FILE" in
  *.js|*.mjs)
    # 주의: `node --check <파일>` 은 ESM 파일의 문법 오류를 조용히 통과시킨다.
    #       CJS 로 파싱하다 실패하면 ESM 으로 재시도하는데 그 경로에서 검사가 빠진다(node 24 확인).
    #       이 프로젝트의 .js 는 전부 ES 모듈이라 그대로 두면 이 검사가 아무것도 못 잡는다.
    #       그래서 stdin 으로 넣고 --input-type=module 을 붙인다. 오류 위치는 [stdin]:줄번호 로 나온다.
    if ! ERR=$(node --check --input-type=module < "$FILE" 2>&1); then
      echo "JS 문법 오류 ($FILE):" >&2
      echo "$ERR" >&2
      exit 2
    fi
    ;;
  *.py)
    if ! ERR=$(python -m py_compile "$FILE" 2>&1); then
      echo "Python 문법 오류 ($FILE):" >&2
      echo "$ERR" >&2
      exit 2
    fi
    ;;
  *.json)
    if ! ERR=$(python -m json.tool "$FILE" /dev/null 2>&1); then
      echo "JSON 문법 오류 ($FILE):" >&2
      echo "$ERR" >&2
      echo "주의: settings.json 의 JSON 모양이 깨지면 그 파일의 규칙과 훅이 통째로 죽는다." >&2
      exit 2
    fi
    ;;
esac
exit 0
