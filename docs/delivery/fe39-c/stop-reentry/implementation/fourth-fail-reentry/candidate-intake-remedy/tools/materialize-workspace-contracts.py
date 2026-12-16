#!/usr/bin/env python3
"""Copy exact workspace contract inputs required by the candidate Vite build."""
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
    parser.add_argument("--revision", required=True)
    parser.add_argument("--diagnostic-root", required=True)
    parser.add_argument("--manifest", required=True)
    args = parser.parse_args()
    root = Path(args.repo_root).resolve()
    diagnostic_root = Path(args.diagnostic_root).resolve()
    manifest_path = Path(args.manifest).resolve()
    if manifest_path.exists():
        parser.error("manifest already exists; use a new evidence path")
    revision = git(root, "rev-parse", args.revision).decode().strip()
    tree = git(root, "rev-parse", f"{revision}^{{tree}}").decode().strip()
    entries = []
    output = git(root, "ls-tree", "-rz", "--full-tree", revision, "--", "packages/contracts")
    for record in output.split(b"\0"):
        if not record:
            continue
        header, path_bytes = record.split(b"\t", 1)
        mode, kind, blob = header.decode("ascii").split(" ")
        if kind != "blob":
            continue
        path = path_bytes.decode("utf-8")
        content = git(root, "cat-file", "blob", blob)
        target = diagnostic_root / path
        if target.exists() and target.read_bytes() != content:
            parser.error(f"refusing to overwrite differing workspace input: {target}")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
        entries.append({"path": path, "mode": mode, "gitBlob": blob,
                        "bytes": len(content), "sha256": sha(content)})
    if not entries:
        parser.error("no packages/contracts files found in candidate revision")
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps({
        "schema": "fe39-c-f4-i3-workspace-contracts-v1",
        "sourceRevision": revision,
        "sourceTree": tree,
        "diagnosticRoot": diagnostic_root.relative_to(root).as_posix(),
        "fileCount": len(entries),
        "totalBytes": sum(entry["bytes"] for entry in entries),
        "files": entries,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"manifest": str(manifest_path), "sourceRevision": revision,
                      "fileCount": len(entries), "totalBytes": sum(entry["bytes"] for entry in entries)},
                     ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
