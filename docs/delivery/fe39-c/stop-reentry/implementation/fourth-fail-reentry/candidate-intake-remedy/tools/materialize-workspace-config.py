#!/usr/bin/env python3
"""Materialize exact root TypeScript config needed by isolated apps/web copies."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess


def git(root: Path, *args: str) -> bytes:
    return subprocess.check_output(["git", "-C", str(root), *args])


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo-root", required=True)
    parser.add_argument("--subject-revision", required=True)
    parser.add_argument("--candidate-revision", required=True)
    parser.add_argument("--subject-copy", required=True)
    parser.add_argument("--candidate-copy", required=True)
    parser.add_argument("--manifest", required=True)
    args = parser.parse_args()
    root = Path(args.repo_root).resolve()
    manifest_path = Path(args.manifest).resolve()
    if manifest_path.exists():
        parser.error("manifest already exists; use a new evidence path")

    copies = []
    for name, revision_arg, copy_arg in (("subject-33fd", args.subject_revision, args.subject_copy),
                                         ("candidate-682", args.candidate_revision, args.candidate_copy)):
        revision = git(root, "rev-parse", revision_arg).decode().strip()
        relative = "tsconfig.base.json"
        content = git(root, "show", f"{revision}:{relative}")
        copy_root = Path(copy_arg).resolve()
        target = copy_root / relative
        if target.exists() and target.read_bytes() != content:
            parser.error(f"refusing to overwrite differing diagnostic config: {target}")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
        copies.append({
            "name": name,
            "productionRevision": revision,
            "sourcePath": relative,
            "sourceGitBlob": git(root, "rev-parse", f"{revision}:{relative}").decode().strip(),
            "targetPath": target.relative_to(root).as_posix(),
            "bytes": len(content),
            "sha256": sha(content),
        })

    if len({copy["sha256"] for copy in copies}) != 1:
        parser.error("subject and candidate workspace configs differ")
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps({
        "schema": "fe39-c-f4-i1-workspace-config-v1",
        "copies": copies,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"manifest": str(manifest_path), "copies": copies}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
