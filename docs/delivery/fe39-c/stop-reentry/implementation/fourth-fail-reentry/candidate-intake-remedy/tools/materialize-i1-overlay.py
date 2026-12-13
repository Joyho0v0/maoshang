#!/usr/bin/env python3
"""Verify frozen apps/web inputs and apply one committed F4-I1 D1-D4 test block."""
import argparse
import hashlib
import json
from pathlib import Path
import stat
import subprocess

TEST_PATH = "apps/web/src/core/session-runtime.test.ts"
MARKER = b"  type I1RequestInput = {"
HELPER_IMPORTS = (
    b"import { createHash } from 'node:crypto';\n"
    b"import { isDeepStrictEqual } from 'node:util';\n\n"
)

def git(root: Path, *args: str) -> bytes:
    return subprocess.check_output(["git", "-C", str(root), *args])

def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()

def parse_tree(root: Path, revision: str) -> list[tuple[str, str, str]]:
    output = git(root, "ls-tree", "-rz", "--full-tree", revision, "--", "apps/web")
    entries = []
    for record in output.split(b"\0"):
        if not record:
            continue
        header, path = record.split(b"\t", 1)
        mode, kind, blob = header.decode("ascii").split(" ")
        if kind == "blob":
            entries.append((mode, blob, path.decode("utf-8")))
    return entries

def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo-root", required=True)
    parser.add_argument("--overlay-source-revision", required=True)
    parser.add_argument("--subject-revision", required=True)
    parser.add_argument("--subject-copy", required=True)
    parser.add_argument("--candidate-revision", required=True)
    parser.add_argument("--candidate-copy", required=True)
    parser.add_argument("--manifest", required=True)
    args = parser.parse_args()

    root = Path(args.repo_root).resolve()
    manifest_path = Path(args.manifest).resolve()
    if manifest_path.exists():
        parser.error("manifest already exists; use a new evidence path")
    source_revision = git(root, "rev-parse", args.overlay_source_revision).decode().strip()
    source_tree = git(root, "rev-parse", f"{source_revision}^{{tree}}").decode().strip()
    source_worktree = root / TEST_PATH
    committed_test = git(root, "show", f"{source_revision}:{TEST_PATH}")
    if committed_test != source_worktree.read_bytes():
        parser.error("overlay source test differs from its committed source revision")
    if committed_test.count(MARKER) != 1:
        parser.error("committed test must contain exactly one D1-D4 overlay marker")
    for import_line in (b"import { createHash } from 'node:crypto';\n",
                        b"import { isDeepStrictEqual } from 'node:util';\n"):
        if committed_test.count(import_line) != 1:
            parser.error("committed D1-D4 source must contain each local helper import exactly once")
    overlay_block = committed_test[committed_test.index(MARKER):]
    if not overlay_block.endswith(b"  });\n});\n"):
        parser.error("overlay must close its final test and the enclosing SessionRuntime suite")
    overlay = HELPER_IMPORTS + overlay_block

    diagnostics = []
    for name, revision_arg, copy_arg in (
        ("subject-33fd", args.subject_revision, args.subject_copy),
        ("candidate-682", args.candidate_revision, args.candidate_copy),
    ):
        revision = git(root, "rev-parse", revision_arg).decode().strip()
        tree = git(root, "rev-parse", f"{revision}^{{tree}}").decode().strip()
        copy_root = Path(copy_arg).resolve()
        files = []
        source_test = None
        for mode, blob, repository_path in parse_tree(root, revision):
            content = git(root, "cat-file", "blob", blob)
            local_path = copy_root / repository_path
            if not local_path.is_file():
                parser.error(f"diagnostic copy is missing {name}:{repository_path}")
            local_bytes = local_path.read_bytes()
            if repository_path == TEST_PATH:
                source_test = content
                if local_bytes != content:
                    parser.error(f"diagnostic test base differs from {name}:{revision}:{repository_path}")
            elif local_bytes != content:
                parser.error(f"diagnostic source differs from {name}:{revision}:{repository_path}")
            actual_mode = stat.S_IMODE(local_path.stat().st_mode)
            expected_exec = int(mode, 8) & 0o111
            if actual_mode & 0o111 != expected_exec:
                parser.error(f"diagnostic mode differs from {name}:{repository_path}")
            files.append({"path": repository_path, "mode": mode, "gitBlob": blob,
                          "bytes": len(content), "sha256": sha(content),
                          "filesystemMode": format(actual_mode, "04o"),
                          "gitExecutableBitMatches": True})
        if source_test is None or not source_test.endswith(b"});\n"):
            parser.error(f"frozen test source for {name} lacks its suite terminator")
        for import_line in (b"import { createHash } from 'node:crypto';\n",
                            b"import { isDeepStrictEqual } from 'node:util';\n"):
            if import_line in source_test:
                parser.error(f"frozen test already contains a D1-D4 helper import: {name}")
        combined_test = HELPER_IMPORTS + source_test[:-4] + overlay_block
        test_path = copy_root / TEST_PATH
        test_path.write_bytes(combined_test)
        diagnostics.append({
            "name": name,
            "productionRevision": revision,
            "productionTree": tree,
            "copyPath": str(copy_root.relative_to(root)),
            "files": files,
            "testOverlay": {
                "sourceRevision": source_revision,
                "sourceTree": source_tree,
                "sourcePath": TEST_PATH,
                "sourceGitBlob": git(root, "rev-parse", f"{source_revision}:{TEST_PATH}").decode().strip(),
                "path": str(test_path.relative_to(root)),
                "helperImportsBytes": len(HELPER_IMPORTS),
                "helperImportsSha256": sha(HELPER_IMPORTS),
                "frozenBaseBytes": len(source_test),
                "frozenBaseSha256": sha(source_test),
                "overlayBytes": len(overlay),
                "overlaySha256": sha(overlay),
                "compositeBytes": len(combined_test),
                "compositeSha256": sha(combined_test),
            },
        })

    hashes = {item["testOverlay"]["overlaySha256"] for item in diagnostics}
    if len(hashes) != 1:
        parser.error("diagnostic copies did not receive the same overlay bytes")
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps({
        "schema": "fe39-c-f4-i1-overlay-manifest-v1",
        "overlaySourceRevision": source_revision,
        "overlaySourceTree": source_tree,
        "overlaySourcePath": TEST_PATH,
        "overlaySha256": next(iter(hashes)),
        "diagnostics": diagnostics,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"manifest": str(manifest_path), "overlaySha256": next(iter(hashes)),
                      "diagnostics": [{"name": item["name"], "files": len(item["files"]),
                                       **item["testOverlay"]} for item in diagnostics]}, ensure_ascii=False))
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
