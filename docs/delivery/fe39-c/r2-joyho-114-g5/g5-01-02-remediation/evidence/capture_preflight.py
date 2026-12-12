#!/usr/bin/env python3
"""Run the locked dependency preflight and retain its raw output and timing."""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import pathlib
import resource
import subprocess
import sys
import time


PREFLIGHT = pathlib.Path("/media/dongli911/Software2/ZhuYunhao/ops/maoshang-flow/dependency_preflight.py")
NODE_BIN = pathlib.Path("/home/dongli911/.nvm/versions/node/v22.22.3/bin")
LOCK_REL = "apps/web/package-lock.json"
LOCK_SHA256 = "67f9b523dadfcfbe6c630dd68ce823b3d93fe9238bb103dac22f9396f0ecfca4"


def utc_now() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--cwd", required=True, type=pathlib.Path)
    parser.add_argument("--evidence-dir", required=True, type=pathlib.Path)
    parser.add_argument("--base-commit", required=True)
    parser.add_argument("--base-tree", required=True)
    parser.add_argument("--overlay-sha256", required=True)
    parser.add_argument("--composite-tree", required=True)
    args = parser.parse_args()

    cwd = args.cwd.resolve()
    evidence_dir = args.evidence_dir.resolve()
    lock_path = cwd / LOCK_REL
    actual_lock_sha256 = hashlib.sha256(lock_path.read_bytes()).hexdigest()
    command = [
        sys.executable,
        str(PREFLIGHT),
        "--cwd",
        str(cwd),
        "--lock-sha256",
        LOCK_SHA256,
        "--lock",
        LOCK_REL,
        "--package-dir",
        "apps/web",
        "--node-bin",
        str(NODE_BIN),
        "--tool",
        "vitest",
        "--tool",
        "tsx",
    ]
    start_utc = utc_now()
    started = time.monotonic()
    cpu_before = os.times()
    rss_before = resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss
    result = subprocess.run(command, cwd=cwd, capture_output=True, text=True, check=False)
    ended = time.monotonic()
    end_utc = utc_now()
    cpu_after = os.times()
    rss_after = resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss

    stdout_path = evidence_dir / "dependency-preflight.stdout.json"
    stderr_path = evidence_dir / "dependency-preflight.stderr.log"
    stdout_path.write_text(result.stdout, encoding="utf-8")
    stderr_path.write_text(result.stderr, encoding="utf-8")
    record = {
        "schemaVersion": "joyho-114-g5-remediation-command-v1",
        "id": "locked-dependency-preflight",
        "kind": "dependency_preflight",
        "argv": command,
        "cwd": str(cwd),
        "startedAtUtc": start_utc,
        "endedAtUtc": end_utc,
        "wallSeconds": round(ended - started, 6),
        "exitCode": result.returncode,
        "signal": None,
        "sourceRevision": args.base_commit,
        "sourceTree": args.base_tree,
        "overlaySha256": args.overlay_sha256,
        "compositeTree": args.composite_tree,
        "lock": LOCK_REL,
        "expectedLockSha256": LOCK_SHA256,
        "actualLockSha256": actual_lock_sha256,
        "nodeBin": str(NODE_BIN),
        "node": "v22.22.3",
        "npm": "11.6.2",
        "stdout": stdout_path.name,
        "stderr": stderr_path.name,
        "stdoutSha256": hashlib.sha256(result.stdout.encode("utf-8")).hexdigest(),
        "stderrSha256": hashlib.sha256(result.stderr.encode("utf-8")).hexdigest(),
        "cpuUserSeconds": round((cpu_after.children_user - cpu_before.children_user), 6),
        "cpuSystemSeconds": round((cpu_after.children_system - cpu_before.children_system), 6),
        "maxChildRssKiB": max(rss_before, rss_after),
        "result": "ready" if result.returncode == 0 else "blocked_by_missing_locked_tools",
    }
    ledger_path = evidence_dir / "command-ledger.json"
    ledger = {
        "schemaVersion": "joyho-114-g5-remediation-ledger-v1",
        "issue": "JOYHO-114",
        "attemptId": "01a2682c-7881-79b1-9194-04f394668846",
        "validation": {
            "cwd": str(cwd),
            "node": "v22.22.3",
            "npm": "11.6.2",
            "lockSha256": actual_lock_sha256,
            "resourcePolicy": "initial CPU <= 2; process-group RSS <= 4 GiB; command execution remains serial",
        },
        "commands": [record],
    }
    ledger_path.write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"ledger": ledger_path.name, "preflight": record}, ensure_ascii=False))
    return result.returncode


if __name__ == "__main__":
    raise SystemExit(main())
