#!/usr/bin/env python3
"""Build append-only I2/I3/I4 evidence from authenticated source revisions."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path


DISPOSITION = "docs/architecture/fe39-c-recovery-r2-design/stop-review/fourth-fail/candidate-intake-disposition"
DISPOSITION_REV = "b1df25738fe55ce62d8fdd527cf7b4f33c093c1a"
CANDIDATE_REV = "6ffed7e8b54beead16e0441b2bff536a7c4e4303"
REVIEW_REV = "0ff857570637ca0336db6bb92d422bbed4c22295"
A_RUN_REV = "989777b66350cf0528213a1de730632b31444a72"
AUTHOR_RUN = "01a256f0-44bf-771d-ae9d-03ca27ed5e43"


def git(repo: Path, *args: str, binary: bool = False):
    result = subprocess.run(["git", *args], cwd=repo, check=True, stdout=subprocess.PIPE)
    return result.stdout if binary else result.stdout.decode("utf-8").strip()


def git_file(repo: Path, revision: str, path: str) -> bytes:
    return git(repo, "show", f"{revision}:{path}", binary=True)


def source_identity(repo: Path, revision: str, path: str) -> dict:
    data = git_file(repo, revision, path)
    return {
        "revision": revision,
        "path": path,
        "bytes": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
        "gitBlob": git(repo, "rev-parse", f"{revision}:{path}"),
    }


def write_json(path: Path, value: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def copy_source(repo: Path, revision: str, source_path: str, dest: Path) -> dict:
    data = git_file(repo, revision, source_path)
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return {
        **source_identity(repo, revision, source_path),
        "copiedTo": str(dest),
    }


def build_i2(repo: Path, evidence_root: Path) -> None:
    original_paths = {
        "runMap": "docs/delivery/fe39-c/stop-reentry/implementation/intake-completion/run-map.json",
        "staticVerification": "docs/delivery/fe39-c/stop-reentry/implementation/intake-completion/static-verification.json",
        "r1Corrections": "docs/delivery/fe39-c/stop-reentry/implementation/corrections.md",
        "f4Corrections": "docs/delivery/fe39-c/stop-reentry/implementation/fourth-fail-reentry/corrections.md",
    }
    source = {
        "disposition": source_identity(repo, DISPOSITION_REV, f"{DISPOSITION}/evidence-remedy.md"),
        "reviewStaticMessages": source_identity(repo, REVIEW_REV, "docs/reviews/fe39-c-stop-reentry/evidence/seal-static-original-messages.json"),
        "reviewSealIntake": source_identity(repo, REVIEW_REV, "docs/reviews/fe39-c-stop-reentry/inputs/leader-seal-review-intake.json"),
        "aAuthorExtractGzip": source_identity(repo, A_RUN_REV, "docs/reviews/fe39-fi-a/inputs/fia-author-evidence-extract.json.gz"),
        "currentRunPhases": source_identity(repo, DISPOSITION_REV, f"{DISPOSITION}/evidence/current-run-phases.json"),
        "authorRunExtract": source_identity(repo, DISPOSITION_REV, f"{DISPOSITION}/evidence/inputs/author-run-extract.json"),
    }
    for name, path in original_paths.items():
        source[name] = source_identity(repo, CANDIDATE_REV, path)

    f4_bytes = git_file(repo, CANDIDATE_REV, original_paths["f4Corrections"])
    typo = b"01a256b5-64c8-7dd0-9ead-972efb20333"
    typo_lines = [i for i, line in enumerate(f4_bytes.decode("utf-8").splitlines(), 1) if typo.decode() in line]

    items = [
        {
            "id": "E1",
            "original": {"artifact": "runMap", "pointer": "/intakeCompletionRun/id", "wrongValue": "01a256b5-08e5-7641-b7be-91f9860dbd64"},
            "correctedFacts": {
                "wrongRunRole": "Leader seal run, 2026-12-08T17:30:35Z–17:40:09Z",
                "authorRunId": "01a256bb-82bc-737e-914e-990e3a7da09c",
                "authorRunWindowUtc": ["2026-12-08T17:37:40Z", "2026-12-08T17:46:33Z"],
                "authorRunTerminal": "completed/error=null",
                "preservedValidSelfTestRunId": "01a2569f-4b7b-7ee3-900e-4eecc04192d4",
                "additionalCorrectionTypo": {
                    "artifact": "f4Corrections",
                    "lineNumbers": typo_lines,
                    "value": typo.decode(),
                    "classification": "separate newly introduced typo; not the historical original UUID",
                },
            },
            "authenticatedSources": ["disposition"],
            "newCorrectionFileOnly": True,
        },
        {
            "id": "E2",
            "original": {"artifact": "staticVerification", "pointer": "/sourceForPlatformFacts"},
            "correctedFacts": {
                "authorRunId": "01a256bb-82bc-737e-914e-990e3a7da09c",
                "author": "professional Web frontend developer",
                "intakeTriggerCommentId": "01a2568d-701f-7922-8154-9d270aa496da",
                "messageSequences": [49, 50, 55, 56],
                "verified": "36/36 paths and mismatch=0; 33fd parent tree valid",
                "unknown": ["numericChildExit", "explicitChildCwd", "CPU/RSS/resource telemetry"],
            },
            "authenticatedSources": ["reviewStaticMessages", "reviewSealIntake", "disposition"],
            "newCorrectionFileOnly": True,
        },
        {
            "id": "E3",
            "original": {"artifact": "r1Corrections", "locator": "R1 run 01a255cd-8a28-79ed-a244-2d513d1beb0c, seq 128–129"},
            "correctedFacts": {
                "role": "original author run, not a Reviewer run",
                "observations": "8 FAIL + 3 contract PASS",
                "scope": "historic R1 evidence; not this intake or a Reviewer rerun",
            },
            "authenticatedSources": ["disposition"],
            "newCorrectionFileOnly": True,
        },
        {
            "id": "E4",
            "original": {"artifact": "aAuthorExtractGzip", "runId": "01a25634-14aa-71fc-bfdc-220b53c1c2dd", "sequences": [124, 128]},
            "correctedFacts": {
                "sessionRuntime": "4 status-snapshot assertion failures",
                "stage9Cache": "4 harness errors (missing export / is not a function)",
                "v2SessionRecovery": "1 recovery failure",
                "visibleTotal": "different categories retained as session=4/cache=4/v2=1; do not call all nine valid product/cache RED",
                "sourceBoundary": "output_truncated=true; missing detail cannot be reconstructed or merged with later D1–D4 evidence",
            },
            "authenticatedSources": ["aAuthorExtractGzip", "disposition"],
            "newCorrectionFileOnly": True,
        },
        {
            "id": "E5",
            "original": {"artifact": "aAuthorExtractGzip", "runId": "01a25634-14aa-71fc-bfdc-220b53c1c2dd", "sequences": [186, 188]},
            "correctedFacts": {
                "seq186": "4 files / 62 PASS, author evidence",
                "seq188": "46 files / 330 PASS, author evidence",
                "numericExit": "unknown where the original message did not expose it; do not substitute this run's 345/338 counts or Reviewer output",
            },
            "authenticatedSources": ["aAuthorExtractGzip", "disposition"],
            "newCorrectionFileOnly": True,
        },
        {
            "id": "E6",
            "original": {"artifact": "aAuthorExtractGzip", "runId": "01a25634-14aa-71fc-bfdc-220b53c1c2dd", "sequences": [190, 201, 203, 205]},
            "correctedFacts": {
                "sequenceMeaning": {
                    "190": "typecheck",
                    "201": "corrected lint result",
                    "203": "build result",
                    "205": "boundary result; 47 files",
                },
                "limits": ["message timestamps do not establish child start/end", "numeric child exits and resource telemetry remain unknown when not exposed", "file list is not a production chunk.modules graph"],
            },
            "authenticatedSources": ["aAuthorExtractGzip", "disposition"],
            "newCorrectionFileOnly": True,
        },
    ]

    source_dir = evidence_root / "i2" / "source"
    copies = [
        copy_source(repo, DISPOSITION_REV, f"{DISPOSITION}/evidence-remedy.md", source_dir / "evidence-remedy.md"),
    ]
    ledger = {
        "schema": "fe39-c-f4-i2-append-only-corrections-v1",
        "asOfUtc": "2026-12-10",
        "sourceRevision": DISPOSITION_REV,
        "oldEvidenceModified": False,
        "oldEvidenceRewritten": False,
        "sourceArtifacts": source,
        "copiedSourceArtifacts": copies,
        "items": items,
        "interpretation": "These are author-authored appended corrections. They do not alter original files, erase historical process defects, or claim missing telemetry was recovered.",
    }
    write_json(evidence_root / "i2" / "i2-correction-ledger.json", ledger)


PHASE_INTERPRETATIONS = {
    122: ("test-overlay-commit", "Prior D1–D6 test-only commit; platform messages do not expose a child exit or collector record."),
    141: ("c488-red-focused", "4th-fail RED observation on source 50655e83; 1 file, 44 cases, 6 FAIL and 38 filtered skips; child/wrapper exit 1, raw is present. This precedes the 682 implementation and is distinct from current D1–D4 overlay."),
    153: ("early-direct-runtime-focused", "6 PASS / 38 filtered skips in an early working-tree phase. No numeric exit, raw, explicit cwd, or resource record was exposed."),
    167: ("early-files-focused", "Files cleanup subset: 3 PASS / 10 filtered skips. Not the full focused suite; no numeric exit/raw/resource record was exposed."),
    169: ("missing-ajv-run", "4 files, 77 cases: 1 FAIL / 76 PASS because ajv/dist/2020.js was missing. Dependency/environment failure, not behavioral RED. Numeric child exit is unknown."),
    180: ("dependency-install-recovery", "npm ci --ignore-scripts emitted added 285 / audited 286 and warnings. Install output is not a test PASS; numeric exit/resources are unknown."),
    182: ("post-install-focused", "After dependency installation, 4 files / 77 PASS. This is a separate early working-tree execution, not the later c488 or 682 records."),
    186: ("c488-implementation-commit", "Commit c488e63 implementation changes; this is a source transition, not a test result."),
    188: ("c488-focused-green", "4 files / 77 PASS from c488e63, collector child/wrapper exit 0; original raw bytes were not available in the accepted candidate. Keep that boundary."),
    194: ("c488-full-web", "46 files / 345 PASS from c488e63, collector child/wrapper exit 0; original raw bytes were not available in the accepted candidate."),
    196: ("c488-typecheck", "Typecheck on c488e63, collector child/wrapper exit 0. Original raw path is absent; byte-equivalent source is recorded separately only when hashes match; do not copy later time/resources backward."),
    198: ("c488-corrected-lint", "Corrected lint on c488e63, collector child/wrapper exit 0. Original raw path absent; any equal-byte copy is a new equivalent source, not restoration."),
    200: ("c488-build", "Production build on c488e63, collector child/wrapper exit 0; original raw bytes unavailable in candidate."),
    202: ("c488-boundary", "Boundary check on c488e63, collector child/wrapper exit 0; original raw absent, equal-byte candidate is not restoration."),
    206: ("c488-file-manifest", "Production dist file list/manifest run; this records artifact files, not actual chunk.modules."),
    210: ("c488-file-manifest-repeat", "Second production file-list run after deleting the first manifest; not a module graph and not restoration of the first file."),
    232: ("files-diagnostics-commit", "Commit adding the Files cleanup diagnostics treatment; source transition, not a test result."),
    234: ("post-fix-direct-focused", "Direct four-file focused command after the Files change; no numeric exit/raw/resource record exposed in the selected message."),
    245: ("682-focused-green", "Focused recovery run against candidate 682db1b; metadata and raw are retained. It remains a filtered focused execution, not the final full-suite count."),
    247: ("682-full-web", "46 files / 345 PASS against candidate 682db1b; child/wrapper exit 0 and raw/metadata are retained."),
    249: ("682-typecheck", "Typecheck against 682db1b; child/wrapper exit 0 and collector metadata/resources retained."),
    251: ("682-corrected-lint", "Corrected lint against 682db1b; child/wrapper exit 0 and collector metadata/resources retained."),
    253: ("682-build", "Production build against 682db1b; child/wrapper exit 0 and collector metadata/resources retained."),
    255: ("682-boundary", "Boundary check against 682db1b; child/wrapper exit 0, 47-file boundary output retained."),
    257: ("682-r3-dist-file-manifest", "r3 production file manifest against 682db1b; it walks dist files and does not include chunks[].modules."),
    265: ("historical-evidence-deletion", "Author command removes 18 earlier raw/metadata/results paths. Preserve the deletion fact and each recoverability limit; no visible output does not prove exit 0 or restore removed bytes."),
}


def build_i4(repo: Path, evidence_root: Path) -> None:
    phases_path = f"{DISPOSITION}/evidence/current-run-phases.json"
    extract_path = f"{DISPOSITION}/evidence/inputs/author-run-extract.json"
    phase_source = json.loads(git_file(repo, DISPOSITION_REV, phases_path))
    extract = json.loads(git_file(repo, DISPOSITION_REV, extract_path))
    source_dir = evidence_root / "i4" / "source"
    phase_copy = copy_source(repo, DISPOSITION_REV, phases_path, source_dir / "current-run-phases.json")
    extract_copy = copy_source(repo, DISPOSITION_REV, extract_path, source_dir / "author-run-extract.json")
    phases = []
    for pair in phase_source["phasePairs"]:
        seq = pair["callSeq"]
        label, interpretation = PHASE_INTERPRETATIONS[seq]
        phases.append({
            **pair,
            "ledgerLabel": label,
            "authorInterpretation": interpretation,
        })
    equivalent_files = [
        (196, "docs/delivery/fe39-c/stop-reentry/implementation/fourth-fail-reentry/evidence/engineering/f4-typecheck-r2.log"),
        (198, "docs/delivery/fe39-c/stop-reentry/implementation/fourth-fail-reentry/evidence/engineering/f4-lint-r2.log"),
        (202, "docs/delivery/fe39-c/stop-reentry/implementation/fourth-fail-reentry/evidence/engineering/f4-boundary-r2.log"),
    ]
    equivalent_sources = []
    for call_seq, path in equivalent_files:
        pair = next(pair for pair in phase_source["phasePairs"] if pair["callSeq"] == call_seq)
        historical_raw = (pair.get("exposedMetadata") or {}).get("raw") or {}
        copied = source_identity(repo, CANDIDATE_REV, path)
        equivalent_sources.append({
            "historicalCallSeq": call_seq,
            "historicalRaw": historical_raw,
            "byteIdenticalCandidate": copied,
            "sha256Match": historical_raw.get("sha256") == copied["sha256"],
            "interpretation": "Byte-equivalent source candidate only; the historical original path remains absent and no later execution time/resources are transferred.",
        })
    ledger = {
        "schema": "fe39-c-f4-i4-append-only-phase-ledger-v1",
        "authorRun": AUTHOR_RUN,
        "selectedMessageCount": phase_source["messageCount"],
        "authenticatedSelectedMessageCount": len(extract.get("messages", [])),
        "completeRunLog": False,
        "completeRunLogMeaning": "The 52 messages are authenticated selections, not the complete platform run transcript.",
        "sourceArtifacts": {
            "phaseNavigation": source_identity(repo, DISPOSITION_REV, phases_path),
            "selectedAuthorMessages": source_identity(repo, DISPOSITION_REV, extract_path),
        },
        "copiedSourceArtifacts": [phase_copy, extract_copy],
        "phasePairs": phases,
        "verifiedEqualByteSources": equivalent_sources,
        "explicitKnownGaps": {
            "missingAjv": phase_source["missingAjvObservation"],
            "installAndRecovery": phase_source["installationAndRecovery"],
            "deletionCount": phase_source["deletion"],
            "nonrecoverableOriginals": [
                "raw files whose bytes are absent and have no byte-identical archived candidate",
                "numeric child exit, explicit cwd, or CPU/RSS/resource fields never exposed by the selected platform messages",
                "the originally deleted 18 evidence paths remain a historical deletion even if equivalent bytes are available elsewhere",
            ],
            "equalByteAlternativeRule": "An independently verified byte-identical candidate may be cited as equivalent source by its own path and digest; it is not described as restored from the missing original path, and its time/resources are not transferred to the old run.",
        },
        "interpretation": "Append-only navigation and source correction. It retains historical missing raw and deletion boundaries; it does not reconstruct raw logs or convert dependency/harness issues into product outcomes.",
    }
    write_json(evidence_root / "i4" / "i4-phase-ledger.json", ledger)


def capture_evidence_lines(log_path: Path) -> list[tuple[int, dict]]:
    observations = []
    for line_number, line in enumerate(log_path.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
        marker = "F4_I1_EVIDENCE "
        if marker not in line:
            continue
        payload = line.split(marker, 1)[1]
        if not payload.startswith("{"):
            continue
        observations.append((line_number, json.loads(payload)))
    return observations


def capture_summary(meta_path: Path, statistics_path: Path, raw_path: Path) -> dict:
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    stats = json.loads(statistics_path.read_text(encoding="utf-8"))
    return {
        "metadataPath": str(meta_path),
        "metadataSha256": hashlib.sha256(meta_path.read_bytes()).hexdigest(),
        "statisticsPath": str(statistics_path),
        "statisticsSha256": hashlib.sha256(statistics_path.read_bytes()).hexdigest(),
        "rawPath": str(raw_path),
        "rawSha256": hashlib.sha256(raw_path.read_bytes()).hexdigest(),
        "runId": meta.get("runId"),
        "collectorSourceRevision": meta.get("sourceRevision"),
        "collectorSourceTree": meta.get("sourceTree"),
        "argv": meta.get("argv"),
        "cwd": meta.get("cwd"),
        "utcStart": meta.get("utcStart"),
        "utcEnd": meta.get("utcEnd"),
        "childExitCode": meta.get("childExitCode"),
        "wrapperExitCode": meta.get("wrapperExitCode"),
        "requestedCpuAffinity": meta.get("requestedCpuAffinity"),
        "observedCpuAffinity": meta.get("observedCpuAffinity"),
        "rssLimitBytes": meta.get("rssLimitBytes"),
        "peakGroupRssBytes": meta.get("peakGroupRssBytes"),
        "cpuUserSeconds": meta.get("cpuUserSeconds"),
        "cpuSystemSeconds": meta.get("cpuSystemSeconds"),
        "inputs": meta.get("inputs"),
        "statistics": stats,
    }


def summarize_observation(line_number: int, data: dict) -> dict:
    requests = data.get("requests", [])
    counts: dict[str, int] = {}
    method_counts: dict[str, int] = {}
    for item in requests:
        kind = item.get("kind", "unknown")
        counts[kind] = counts.get(kind, 0) + 1
        method = ((item.get("request") or {}).get("method"))
        if method:
            method_counts[method] = method_counts.get(method, 0) + 1
    checks = data.get("checks", [])
    return {
        "signature": data.get("signature"),
        "scenario": data.get("scenario"),
        "summary": data.get("summary"),
        "checks": checks,
        "failedCheckIds": [check.get("id") for check in checks if not check.get("passed")],
        "requestCountsByKind": counts,
        "requestCountsByHttpMethod": method_counts,
        "hydrationRequestCount": sum(1 for item in requests if "hydration" in str(item.get("kind", "")).lower() or "hydration" in str((item.get("request") or {}).get("href", "")).lower()),
        "otherGetCount": sum(1 for item in requests if ((item.get("request") or {}).get("method") == "GET" and item.get("kind") != "status-read-get")),
        "requestCount": len(requests),
        "beforeRecovery": data.get("beforeRecovery"),
        "requests": requests,
        "sleepSnapshots": data.get("sleepSnapshots"),
        "afterRecovery": data.get("afterRecovery"),
        "failure": data.get("failure"),
        "rawLogLine": line_number,
    }


def build_i1(worktree: Path, evidence_root: Path) -> None:
    i1_dir = evidence_root / "i1"
    overlay = json.loads((i1_dir / "overlay-manifest-r4.json").read_text(encoding="utf-8"))
    workspace_config = json.loads((i1_dir / "workspace-config-manifest-r4.json").read_text(encoding="utf-8"))
    candidate = next(item for item in overlay["diagnostics"] if item["name"] == "candidate-682")
    subject = next(item for item in overlay["diagnostics"] if item["name"] == "subject-33fd")
    red_name = "i1-red-33fd-r4-20261210"
    green_name = "i1-green-682-r4-20261210"
    focused_name = "i1-focused-session-runtime-682-r4-20261210"
    phases = {
        "red": capture_summary(i1_dir / f"{red_name}.json", i1_dir / f"{red_name}-results.json", i1_dir / f"{red_name}.log"),
        "green": capture_summary(i1_dir / f"{green_name}.json", i1_dir / f"{green_name}-results.json", i1_dir / f"{green_name}.log"),
        "nonFilteredFocused": capture_summary(i1_dir / f"{focused_name}.json", i1_dir / f"{focused_name}-results.json", i1_dir / f"{focused_name}.log"),
    }
    phase_files = {
        "red": i1_dir / f"{red_name}.log",
        "green": i1_dir / f"{green_name}.log",
    }
    observations: dict[str, dict[str, dict]] = {}
    for phase, path in phase_files.items():
        for line_number, data in capture_evidence_lines(path):
            observations.setdefault(data["signature"], {})[phase] = summarize_observation(line_number, data)
    signature_rows = []
    for number in range(1, 5):
        signature = f"F4-I1-D{number}"
        red = observations.get(signature, {}).get("red")
        green = observations.get(signature, {}).get("green")
        signature_rows.append({
            "signature": signature,
            "red": red,
            "green": green,
            "redRequiredOutcome": "PendingCommandRecoveryError at original recovery deadline, terminal failed-stable state and RECOVERY_WINDOW_EXPIRED problem",
            "redObserved": bool(red and red.get("failedCheckIds")),
            "greenAllObligationsPassed": bool(green and green.get("summary", {}).get("failed") == 0 and green.get("summary", {}).get("passed") == 14),
        })
    result = {
        "schema": "fe39-c-f4-i1-red-green-acceptance-v1",
        "sourceRevision": overlay["overlaySourceRevision"],
        "sourceTree": overlay["overlaySourceTree"],
        "sameOverlaySha256": overlay["overlaySha256"],
        "overlaySourcePath": overlay["overlaySourcePath"],
        "subjectProduction": {"revision": subject["productionRevision"], "tree": subject["productionTree"]},
        "candidateProduction": {"revision": candidate["productionRevision"], "tree": candidate["productionTree"]},
        "testOverlay": {
            "subjectOriginalBytes": next(file for file in subject["files"] if file["path"] == overlay["overlaySourcePath"]),
            "candidateOriginalBytes": next(file for file in candidate["files"] if file["path"] == overlay["overlaySourcePath"]),
            "bothDiagnosticCopiesUseSameAppendedOverlay": True,
            "workspaceConfigInput": workspace_config,
        },
        "phases": phases,
        "signatureAcceptance": signature_rows,
        "historicalGuard": {
            "earlierD1AssertionChange": "The earlier D1 status-503-to-expiry assertion remains part of the old failure record; the new test overlay does not rewrite it or retrospectively pass it.",
            "implementationFailureCountBeforeThisPackage": 4,
            "stopAutomaticReworkHistoryPreserved": True,
        },
        "limits": ["These are isolated diagnostic copies and test overlay evidence, not real API/browser/PG integration.", "RED proves the frozen subject behavior for these four signatures; it is not a new independent Review.", "The collector wrapper's source revision identifies the author worktree, while the overlay manifest separately identifies the actual subject/candidate app source revisions and trees."],
    }
    write_json(evidence_root / "i1" / "i1-red-green-acceptance.json", result)


def build_i3(worktree: Path, evidence_root: Path) -> None:
    worktree = worktree.resolve()
    evidence_root = evidence_root.resolve()
    run_dir = evidence_root / "i1" / "build"
    candidate = worktree / "docs/delivery/fe39-c/stop-reentry/implementation/fourth-fail-reentry/candidate-intake-remedy/diagnostics/candidate-682-r4"
    dist = candidate / "apps/web/.candidate-intake-observer-dist-r2"
    modules_file = run_dir / "production-modules-observed-r2.json"
    build_meta_file = run_dir / "i3-observer-build-682-r4-retry2-20261210.json"
    build_stdout_file = run_dir / "i3-observer-build-682-r4-retry2-20261210-capture-stdout.json"
    boundary_meta_file = run_dir / "i3-boundary-same-observer-artifact-682-r4-20261210.json"
    boundary_stdout_file = run_dir / "i3-boundary-same-observer-artifact-682-r4-20261210-capture-stdout.json"
    modules = json.loads(modules_file.read_text(encoding="utf-8"))
    build_meta = json.loads(build_meta_file.read_text(encoding="utf-8"))
    build_stdout = json.loads(build_stdout_file.read_text(encoding="utf-8"))
    boundary_meta = json.loads(boundary_meta_file.read_text(encoding="utf-8"))
    boundary_stdout = json.loads(boundary_stdout_file.read_text(encoding="utf-8"))
    output_files = []
    for path in sorted(p for p in dist.rglob("*") if p.is_file()):
        data = path.read_bytes()
        output_files.append({"path": path.relative_to(dist).as_posix(), "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()})
    chunks = modules.get("chunks", [])
    module_rows = [row for chunk in chunks for row in chunk.get("modules", [])]
    ids = [row.get("id", "") for row in module_rows]

    def matches(token: str) -> list[dict]:
        return [{"id": row.get("id"), "renderedLength": row.get("renderedLength"), "removedExports": row.get("removedExports", [])} for row in module_rows if token in row.get("id", "")]

    forbidden_tokens = ["/openapi/v2/review/2.2.0-review/", "stage9-review-adapter", "stage9-fixtures", "RecoveryFixturePanel"]
    forbidden_hits = {token: matches(token) for token in forbidden_tokens}
    required = {
        "formalV2Client": matches("/openapi/v2/client.mjs"),
        "formalV2Document": matches("/openapi/v2/document.json"),
        "v1OpenapiRaw": matches("/openapi/openapi.yaml?raw"),
        "webV1Client": matches("web-v1-client.ts"),
        "webV2Client": matches("web-v2-client.ts"),
        "stage9Contract": matches("stage9-contract.ts"),
    }
    build_raw = Path(build_meta["raw"]["path"])
    boundary_raw = Path(boundary_meta["raw"]["path"])
    build_raw_bytes = build_raw.read_bytes()
    boundary_raw_bytes = boundary_raw.read_bytes()
    overlay = json.loads((run_dir.parent / "overlay-manifest-r4.json").read_text(encoding="utf-8"))
    candidate_input = next(item for item in overlay["diagnostics"] if item["name"] == "candidate-682")
    result = {
        "schema": "fe39-c-f4-i3-observer-artifact-ledger-v1",
        "applicationSourceRevision": candidate_input["productionRevision"],
        "applicationSourceTree": candidate_input["productionTree"],
        "testOverlayRevision": overlay["overlaySourceRevision"],
        "testOverlayTree": overlay["overlaySourceTree"],
        "testOverlaySha256": overlay["overlaySha256"],
        "collectorExecutionSourceRevision": build_meta.get("sourceRevision"),
        "collectorExecutionSourceTree": build_meta.get("sourceTree"),
        "candidateDiagnosticRoot": "diagnostics/candidate-682-r4",
        "observerConfig": {
            "sourcePath": "docs/delivery/fe39-c/r2-production-observer.config.mts",
            "sha256": "5d61c0726d97e19b79eb48608ccc0416d838e047003264f55288eaedce61f0c1",
            "executionMetadata": "observer-copy-manifest.json",
        },
        "build": {
            "metadataPath": str(build_meta_file.relative_to(worktree)),
            "metadataSha256": hashlib.sha256(build_meta_file.read_bytes()).hexdigest(),
            "wrapperExitCode": build_meta.get("wrapperExitCode"),
            "childExitCode": build_meta.get("childExitCode"),
            "utcStart": build_meta.get("utcStart"),
            "utcEnd": build_meta.get("utcEnd"),
            "argv": build_meta.get("argv"),
            "cwd": build_meta.get("cwd"),
            "peakGroupRssBytes": build_meta.get("peakGroupRssBytes"),
            "cpuUserSeconds": build_meta.get("cpuUserSeconds"),
            "cpuSystemSeconds": build_meta.get("cpuSystemSeconds"),
            "raw": build_meta.get("raw"),
            "rawFile": {
                "path": str(build_raw.relative_to(worktree)),
                "bytes": len(build_raw_bytes),
                "sha256": hashlib.sha256(build_raw_bytes).hexdigest(),
                "text": build_raw_bytes.decode("utf-8", errors="replace"),
            },
            "stdoutSummary": build_stdout,
        },
        "boundary": {
            "metadataPath": str(boundary_meta_file.relative_to(worktree)),
            "metadataSha256": hashlib.sha256(boundary_meta_file.read_bytes()).hexdigest(),
            "wrapperExitCode": boundary_meta.get("wrapperExitCode"),
            "childExitCode": boundary_meta.get("childExitCode"),
            "utcStart": boundary_meta.get("utcStart"),
            "utcEnd": boundary_meta.get("utcEnd"),
            "argv": boundary_meta.get("argv"),
            "cwd": boundary_meta.get("cwd"),
            "sameOutputPath": True,
            "outputPath": str(dist.relative_to(worktree)),
            "raw": boundary_meta.get("raw"),
            "rawFile": {
                "path": str(boundary_raw.relative_to(worktree)),
                "bytes": len(boundary_raw_bytes),
                "sha256": hashlib.sha256(boundary_raw_bytes).hexdigest(),
                "text": boundary_raw_bytes.decode("utf-8", errors="replace"),
            },
            "stdoutSummary": boundary_stdout,
        },
        "artifact": {
            "fileCount": len(output_files),
            "totalBytes": sum(row["bytes"] for row in output_files),
            "files": output_files,
            "artifactCommitted": False,
        },
        "modules": {
            "file": str(modules_file.relative_to(worktree)),
            "bytes": modules_file.stat().st_size,
            "sha256": hashlib.sha256(modules_file.read_bytes()).hexdigest(),
            "chunkCount": len(chunks),
            "assetCount": len(modules.get("assets", [])),
            "chunkModuleRowCount": len(module_rows),
            "requiredConsumerRows": required,
            "forbiddenTokenRows": forbidden_hits,
            "reviewFixturesExcludedFromObservedModuleIds": all(not rows for rows in forbidden_hits.values()),
            "stage9Contract921ByteException": [row for row in required["stage9Contract"] if row.get("renderedLength") == 921],
            "moduleIds": ids,
        },
        "limits": ["This observer captures the Vite output module graph and does not claim browser module loading.", "The 47-file r3 manifest is not substituted for this chunk.modules record.", "The observer build is this candidate's own execution and does not retroactively validate historical builds."],
    }
    write_json(run_dir / "i3-observer-artifact-ledger.json", result)


def build_command_ledger(evidence_root: Path) -> None:
    run_root = evidence_root
    entries = []
    for path in sorted(run_root.rglob("*.json")):
        if "capture-stdout" in path.name or path.name.endswith("-results.json"):
            continue
        try:
            meta = json.loads(path.read_text(encoding="utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            continue
        if not all(key in meta for key in ("label", "runId", "argv", "cwd", "utcStart", "childExitCode", "wrapperExitCode")):
            continue
        raw = meta.get("raw") or {}
        raw_path = Path(raw["path"]) if raw.get("path") else None
        raw_exists = bool(raw_path and raw_path.is_file())
        observed_outcome = None
        if "collector-fixed-regression" in meta["label"] and raw_exists:
            text = raw_path.read_text(encoding="utf-8", errors="replace")
            observed_outcome = {
                "testCount": 7 if "Ran 7 tests" in text else None,
                "passed": "OK" in text and "FAILED" not in text,
                "resultLine": next((line.strip() for line in text.splitlines() if line.strip() in ("OK", "FAILED")), None),
            }
        entry = {
            "label": meta["label"],
            "scope": meta.get("scope"),
            "platformRunId": meta.get("runId"),
            "collectorSourceRevision": meta.get("sourceRevision"),
            "collectorSourceTree": meta.get("sourceTree"),
            "metadata": {"path": str(path.relative_to(evidence_root)), "bytes": path.stat().st_size, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()},
            "argv": meta.get("argv"),
            "cwd": meta.get("cwd"),
            "utcStart": meta.get("utcStart"),
            "utcEnd": meta.get("utcEnd"),
            "childExitCode": meta.get("childExitCode"),
            "wrapperExitCode": meta.get("wrapperExitCode"),
            "signal": meta.get("signal"),
            "launchError": meta.get("launchError"),
            "requestedCpuAffinity": meta.get("requestedCpuAffinity"),
            "observedCpuAffinity": meta.get("observedCpuAffinity"),
            "rssLimitBytes": meta.get("rssLimitBytes"),
            "peakGroupRssBytes": meta.get("peakGroupRssBytes"),
            "cpuUserSeconds": meta.get("cpuUserSeconds"),
            "cpuSystemSeconds": meta.get("cpuSystemSeconds"),
            "raw": {**raw, "present": raw_exists, "sha256Verified": bool(raw_exists and hashlib.sha256(raw_path.read_bytes()).hexdigest() == raw.get("sha256"))},
            "statistics": meta.get("statistics"),
            "statisticsReason": meta.get("statisticsReason"),
            "collectionErrors": meta.get("collectionErrors"),
            "inputs": meta.get("inputs"),
            "observedOutcome": observed_outcome,
        }
        entries.append(entry)
    ledger = {
        "schema": "fe39-c-f4-current-run-command-ledger-v1",
        "platformRunId": "01a2601d-4c77-7b65-9f12-1b543a6fb842",
        "issueId": "01a25590-4ed6-7299-ab66-ed055e6de2c7",
        "triggerCommentId": "01a2601d-4c5c-7b5d-b455-544a3907cf0c",
        "commandCount": len(entries),
        "commands": entries,
        "historicalAttemptsReference": "i1/attempt-ledger.json retains the initial overlay/harness failures; no prior result is overwritten by this ledger.",
    }
    write_json(evidence_root / "current-run-command-ledger.json", ledger)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--canonical-repo", type=Path, required=True)
    parser.add_argument("--worktree", type=Path, required=True)
    parser.add_argument("--evidence-root", type=Path, required=True)
    args = parser.parse_args()
    evidence_root = args.evidence_root if args.evidence_root.is_absolute() else args.worktree / args.evidence_root
    build_i2(args.canonical_repo, evidence_root)
    build_i1(args.worktree, evidence_root)
    build_i4(args.canonical_repo, evidence_root)
    build_i3(args.worktree, evidence_root)
    build_command_ledger(evidence_root)


if __name__ == "__main__":
    main()
