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

INPUT=$(cat)  # Claude 가 보낸 JSON (tool_name, tool_input 등)
FILE=$(printf '%s' "$INPUT" | python -c "import sys,json; print(json.load(sys.stdin).get('tool_input',{}).get('file_path',''))" 2>/dev/null)

[ -z "$FILE" ] && exit 0
[ -f "$FILE" ] || exit 0

case "$FILE" in
  *.js|*.mjs)
    if ! ERR=$(node --check "$FILE" 2>&1); then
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
