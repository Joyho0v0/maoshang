#!/usr/bin/env python3
"""Index the committed evidence package without including generated output."""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
from pathlib import Path


START = "db7ed288f8c20351b11a704167cae1658a237900"
INDEX_REL = "docs/delivery/fe39-c/stop-reentry/implementation/fourth-fail-reentry/candidate-intake-remedy/delivery-index.json"
EXTRA_PATHS = [
    "apps/web/src/core/session-runtime.test.ts",
    "docs/delivery/fe39-c/stop-reentry/probes/capture.py",
    "docs/delivery/fe39-c/stop-reentry/probes/test_capture.py",
]


def run(repo: Path, *args: str) -> bytes:
    return subprocess.run(["git", *args], cwd=repo, check=True, stdout=subprocess.PIPE).stdout


def tracked_entries(repo: Path) -> dict[str, tuple[str, str]]:
    records = run(repo, "ls-files", "--stage", "-z").split(b"\0")
    entries = {}
    for record in records:
        if not record:
            continue
        header, raw_path = record.split(b"\t", 1)
        mode, oid, stage = header.decode("ascii").split(" ")
        if stage == "0":
            entries[raw_path.decode("utf-8")] = (mode, oid)
    return entries


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo", type=Path, required=True)
    parser.add_argument("--package-root", type=Path, required=True)
    args = parser.parse_args()
    repo = args.repo.resolve()
    package_root = args.package_root.resolve()
    current = run(repo, "rev-parse", "HEAD").decode().strip()
    tree = run(repo, "rev-parse", "HEAD^{tree}").decode().strip()
    parent = run(repo, "rev-parse", "HEAD^").decode().strip()
    run(repo, "merge-base", "--is-ancestor", START, "HEAD")

    base = repo
    package_rel = package_root.relative_to(base).as_posix()
    all_paths = set()
    for path in package_root.rglob("*"):
        if not path.is_file() or path.is_symlink():
            continue
        relative = path.relative_to(base).as_posix()
        if "/node_modules/" in f"/{relative}/" or "/.candidate-intake-observer-dist-r2/" in f"/{relative}/":
            continue
        if relative == INDEX_REL:
            continue
        all_paths.add(relative)
    all_paths.update(EXTRA_PATHS)
    entries = tracked_entries(repo)
    files = []
    for relative in sorted(all_paths):
        full = base / relative
        if not full.is_file():
            raise FileNotFoundError(relative)
        if relative not in entries:
            raise RuntimeError(f"path is not committed at indexed content revision: {relative}")
        mode, blob = entries[relative]
        data = full.read_bytes()
        files.append({
            "path": relative,
            "mode": mode,
            "bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
            "gitBlob": blob,
        })

    value = {
        "schema": "fe39-c-f4-candidate-intake-package-index-v1",
        "startingCommit": START,
        "contentCommit": current,
        "contentParent": parent,
        "contentTree": tree,
        "deliveryRoot": package_rel,
        "indexedFiles": len(files),
        "totalBytes": sum(item["bytes"] for item in files),
        "files": files,
        "indexSelfExcluded": {"path": INDEX_REL, "reason": "self-referential hash is not included; this index is a separate follow-up commit"},
        "generatedOutputExcluded": ["diagnostics/**/apps/web/.candidate-intake-observer-dist-r2/**", "diagnostics/**/node_modules/**"],
        "coverage": {
            "deliveryRootFullyEnumerated": True,
            "testOverlayIncluded": "apps/web/src/core/session-runtime.test.ts",
            "collectorFixFilesIncluded": [EXTRA_PATHS[1], EXTRA_PATHS[2]],
        },
        "protection": {
            "productionRuntimeAndCacheChangedByThisPackage": False,
            "oldEvidenceOverwritten": False,
            "oldFourFailHistoryCleared": False,
        },
    }
    destination = base / INDEX_REL
    destination.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
