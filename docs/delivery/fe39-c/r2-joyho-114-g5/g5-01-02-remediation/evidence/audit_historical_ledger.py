#!/usr/bin/env python3
"""Summarize missing historic command evidence without changing the source ledger."""

from __future__ import annotations

import hashlib
import json
import pathlib


SOURCE = pathlib.Path("docs/delivery/fe39-c/r2-joyho-114-g5/r2-command-ledger.json")
OUTPUT = pathlib.Path(__file__).with_name("historical-ledger-gaps.json")


def main() -> None:
    raw = SOURCE.read_bytes()
    ledger = json.loads(raw)
    commands = ledger["commands"]
    rows = []
    for command in commands:
        started = command.get("startedAtUtc")
        source = command.get("sourceRevision")
        inputs = command.get("inputDigests")
        rows.append(
            {
                "id": command.get("id"),
                "startedAtUtc": started,
                "endUtc": None,
                "cwd": command.get("cwd"),
                "sourceRevision": source,
                "inputDigests": inputs,
                "raw": command.get("raw"),
                "missing": {
                    "startUtc": started is None,
                    "endUtc": True,
                    "sourceRevision": source is None,
                    "inputDigests": inputs is None,
                },
                "reason": "The immutable prior ledger does not persist this value; terminal output and filesystem timestamps cannot establish it reliably.",
            }
        )
    report = {
        "schemaVersion": "joyho-114-g5-historical-ledger-audit-v1",
        "source": str(SOURCE),
        "sourceSha256": hashlib.sha256(raw).hexdigest(),
        "sourceRevision": "17d66394a1ed13c4ddf6f0973922a2a4986bf55f",
        "commandCount": len(commands),
        "missingStartUtcCount": sum(row["missing"]["startUtc"] for row in rows),
        "missingEndUtcCount": sum(row["missing"]["endUtc"] for row in rows),
        "missingSourceRevisionCount": sum(row["missing"]["sourceRevision"] for row in rows),
        "missingInputDigestsCount": sum(row["missing"]["inputDigests"] for row in rows),
        "commands": rows,
        "handling": "Prior ledger, command records, and raw logs remain unchanged. Unknown historical values are reported as missing rather than reconstructed.",
    }
    OUTPUT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({key: report[key] for key in ("sourceSha256", "commandCount", "missingStartUtcCount", "missingEndUtcCount", "missingSourceRevisionCount", "missingInputDigestsCount")}, ensure_ascii=False))


if __name__ == "__main__":
    main()
