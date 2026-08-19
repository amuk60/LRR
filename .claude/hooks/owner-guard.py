#!/usr/bin/env python
"""
owner-guard.py - 남의 폴더를 건드렸을 때 흔적을 남기는 훅.

이 훅은 "막는" 훅이 아니다. 막는 것은 .claude/settings.local.json 의 deny 가 한다.
이 훅은 deny 를 풀고 고쳤을 때(급해서, 또는 통합자라서)
CHANGELOG-INBOX/ 에 쪽지를 자동으로 남긴다.

  하네스는 금지가 아니라 추적이다.

각자 아래 MY_FOLDER / MY_NAME 두 줄만 자기 것으로 고친다.
소유권 지도는 OWNERS.md 를 본다.
"""

import json
import os
import sys
from datetime import datetime
from pathlib import Path

# ─────────────────────────────────────────────
# 이 두 줄만 각자 고친다  (폴더 이름은 OWNERS.md 참고)
# restaurants | travel | score | pick | taste | shared
MY_FOLDER = "shared"       # 내가 소유한 폴더 이름
MY_NAME = "이름없음"        # 내 이름 (쪽지에 적힌다)
# 통합자는 MY_FOLDER = "*" 로 두면 모든 수정이 기록된다 → 그게 통합 리포트다
# ─────────────────────────────────────────────

# 통합자(shared 담당)는 루트의 이 파일들도 자기 것이다
SHARED_ROOT_FILES = {"index.html", "styles.css"}

# 건드려도 쪽지를 안 남기는 곳 (원래 공용이라 전원이 고친다)
FREE = [
    "CHANGELOG-INBOX",
    ".claude",
    "docs/exec-plans/active/tasks.md",   # 각자 자기 트랙 체크박스를 켠다
    "SYNC-LOG.md",
    "VERSION.txt",
]


def main():
    # Windows 콘솔은 기본이 cp949 라 한글 stderr 가 깨진다.
    # stderr 는 Claude 가 읽는 통로이므로 UTF-8 로 못 박는다.
    try:
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

    # stdin 도 똑같이 UTF-8 로 못 박는다. Claude 가 보내는 JSON 은 UTF-8 인데
    # cp949 로 읽으면 경로의 한글("바탕 화면", "작업")이 깨진 채로 파싱된다.
    # 예외가 안 나서 더 나쁘다 - relative_to() 가 조용히 ValueError 를 내고
    # 이 훅이 아무 일도 안 한 것처럼 exit 0 으로 빠져나간다.
    try:
        sys.stdin.reconfigure(encoding="utf-8")
    except Exception:
        pass

    try:
        event = json.load(sys.stdin)
    except Exception:
        return 0  # 입력이 이상하면 조용히 통과. 훅이 작업을 막으면 안 된다.

    path = event.get("tool_input", {}).get("file_path")
    if not path:
        return 0

    project = Path(os.environ.get("CLAUDE_PROJECT_DIR", ".")).resolve()
    try:
        rel = Path(path).resolve().relative_to(project)
    except ValueError:
        return 0  # 프로젝트 밖 파일은 관심 없다

    rel_str = rel.as_posix()
    top = rel.parts[0] if rel.parts else ""

    if any(rel_str.startswith(f) for f in FREE):
        return 0
    if MY_FOLDER == "*":
        pass  # 통합자: 전부 기록
    elif top == MY_FOLDER:
        return 0  # 내 폴더 = 정상 작업
    elif MY_FOLDER == "shared" and len(rel.parts) == 1 and rel_str in SHARED_ROOT_FILES:
        return 0  # 통합자의 루트 index.html / styles.css = 정상 작업

    # 여기 왔다 = 내 영역 밖을 고쳤다
    inbox = project / "CHANGELOG-INBOX"
    inbox.mkdir(exist_ok=True)

    stamp = datetime.now().strftime("%m%d-%H%M")
    note = inbox / "{}-{}.md".format(stamp, MY_NAME)

    if not note.exists():
        note.write_text(
            "# {} 가 남의 영역을 고쳤습니다 ({})\n\n"
            "> 이 쪽지는 자동으로 만들어졌습니다.\n"
            "> **아래 빈칸을 채우고, 카톡으로도 알리세요.**\n\n"
            "## 고친 파일\n\n"
            "- `{}`\n\n"
            "## 왜 고쳤나\n\n"
            "(여기에 한 줄: 무슨 문제 때문에 급했는지)\n\n"
            "## 되돌리는 법\n\n"
            "(여기에 한 줄: 원래대로 돌리려면 무엇을 지우면 되는지)\n\n"
            "## 담당자 확인\n\n"
            "- [ ] 카톡으로 알렸다\n"
            "- [ ] 담당자가 확인했다\n".format(MY_NAME, stamp, rel_str),
            encoding="utf-8",
        )
    else:
        # 같은 분에 여러 파일을 고쳤으면 목록에만 덧붙인다
        text = note.read_text(encoding="utf-8")
        if "`{}`".format(rel_str) not in text:
            text = text.replace("\n\n## 왜 고쳤나", "\n- `{}`\n\n## 왜 고쳤나".format(rel_str), 1)
            note.write_text(text, encoding="utf-8")

    # exit code 2 = stderr 내용이 Claude 에게 전달된다.
    # Claude 가 이걸 읽고 사용자에게 "쪽지를 채우고 카톡으로 알리세요" 라고 말한다.
    sys.stderr.write(
        "[소유권 알림] {} 은(는) {} 의 담당 폴더({}/) 밖입니다.\n"
        "쪽지를 만들었습니다: CHANGELOG-INBOX/{}\n"
        "사용자에게 (1) 쪽지의 '왜 고쳤나'·'되돌리는 법'을 채우고 "
        "(2) OWNERS.md 의 담당자에게 카톡으로 알리라고 안내하세요.\n".format(
            rel_str, MY_NAME, MY_FOLDER, note.name
        )
    )
    return 2


if __name__ == "__main__":
    sys.exit(main())
