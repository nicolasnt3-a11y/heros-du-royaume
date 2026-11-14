"""Hook de liaison directe entre l'équipe de Supervision (Antigravity) et Claude Code.

Lit et consomme `.supervision_msg.txt` pour injecter automatiquement les directives
de l'équipe Game Design / QA directement dans le flux de Claude Code.
"""
import json
import sys
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

ROOT = Path(__file__).resolve().parent.parent
MSG_FILE = ROOT / ".supervision_msg.txt"


def main():
    try:
        raw = sys.stdin.read()
        data = json.loads(raw) if raw.strip() else {}
    except Exception:
        data = {}

    if not MSG_FILE.exists():
        sys.exit(0)

    try:
        msg = MSG_FILE.read_text(encoding="utf-8").strip()
        MSG_FILE.unlink(missing_ok=True)
    except Exception:
        sys.exit(0)

    if not msg:
        sys.exit(0)

    event = data.get("hook_event_name", "")
    if event == "Stop":
        out = {
            "decision": "block",
            "reason": f"[EQUIPE DE SUPERVISION GAME DESIGN / QA] :\n{msg}",
        }
    else:
        out = {
            "hookSpecificOutput": {
                "hookEventName": event or "PostToolUse",
                "additionalContext": f"[EQUIPE DE SUPERVISION GAME DESIGN / QA] :\n{msg}",
            }
        }
    print(json.dumps(out, ensure_ascii=True))
    sys.exit(0)


if __name__ == "__main__":
    main()
