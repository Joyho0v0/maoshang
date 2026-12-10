#!/usr/bin/env python3
"""Copy the approved observer config into a candidate diagnostic repository."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

SOURCE_PATH = "docs/delivery/fe39-c/r2-production-observer.config.mts"
EXPECTED_SHA256 = "5d61c0726d97e19b79eb48608ccc0416d838e047003264f55288eaedce61f0c1"
TARGET_PATH = "docs/delivery/fe39-c/r2-production-observer.config.mts"


def git(root: Path, *args: str) -> bytes:
    return subprocess.check_output(["git", "-C", str(root), *args])


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo-root", required=True)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--candidate-copy", required=True)
    parser.add_argument("--manifest", required=True)
    args = parser.parse_args()
    root = Path(args.repo_root).resolve()
    copy_root = Path(args.candidate_copy).resolve()
    manifest_path = Path(args.manifest).resolve()
    if manifest_path.exists():
        parser.error("manifest already exists; use a new evidence path")
    revision = git(root, "rev-parse", args.revision).decode().strip()
    content = git(root, "show", f"{revision}:{SOURCE_PATH}")
    digest = hashlib.sha256(content).hexdigest()
    if digest != EXPECTED_SHA256:
        parser.error(f"approved observer bytes differ: {digest}")
    target = copy_root / TARGET_PATH
    if target.exists():
        parser.error(f"refusing to overwrite observer config: {target}")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content)
    manifest = {
        "schema": "fe39-c-f4-i3-observer-copy-v1",
        "sourceRevision": revision,
        "sourcePath": SOURCE_PATH,
        "sourceGitBlob": git(root, "rev-parse", f"{revision}:{SOURCE_PATH}").decode().strip(),
        "targetPath": target.relative_to(root).as_posix(),
        "bytes": len(content),
        "sha256": digest,
    }
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(manifest, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
