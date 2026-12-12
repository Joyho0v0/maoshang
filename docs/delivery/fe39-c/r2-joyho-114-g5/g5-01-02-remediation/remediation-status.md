## G5-01 / G5-02 remediation attempt

This appendix is additive. The prior G5 ledger, its raw output, delivery index, signed inputs, production files, and application code are unchanged.

### Exact and write scope

- Starting commit: `17d66394a1ed13c4ddf6f0973922a2a4986bf55f`
- Starting tree: `8039ea16ce5f841084ff2e25f24947f3294d1459`
- Validation overlay: only `apps/web/src/core/stage9-review-adapter.test.ts`
- Final overlay SHA-256: `728fa2ba0619a04903f982c945941970f8ef44b8a0141293d0828f0c688b5c63`
- Final composite validation tree: `650ce5b9bb8bd719314656da6a1653cd57d9d482`
- Overlay patch artifacts are stored as deterministic `overlay.patch.gz` files; the recorded overlay SHA-256 is for the decompressed patch bytes.
- Frozen inputs: candidate/runtime/manifest and lockfile as present in the exact base; the Web lock SHA-256 is `67f9b523dadfcfbe6c630dd68ce823b3d93fe9238bb103dac22f9396f0ecfca4`.

### Added actual-chain coverage

The test-only delta adds 335 parameterized actual `SessionRuntime` + generated-client cases:

- 36 mutation operations × 4 initial causes (202, aborted POST timeout, 502, 503) resolve through the same key to signed `SUCCEEDED` status and receipt. Assertions observe the command snapshot, status GET key/operation/request ID, original POST count, body, ETag, and hydration boundary.
- 36 mutation operations × 4 status states exercise `IN_PROGRESS`, `RECOVERY_REQUIRED` and same-command replay, `SUCCEEDED`, and terminal `FAILED`; assertions observe status reads, replay count, POST count, stable snapshot identity, and hydration.
- 36 cross-operation status rejections preserve the command snapshot, then recover on a valid same-key status response.
- U1–U6 status-read failures (malformed JSON, missing response header, cross-operation status, 403, 500, and network disconnect) preserve the original snapshot and recover on the next valid same-key read.
- T6–T7 cover DocumentVersion success GET, hydration 403/offline receipts, and TaskComment create/detach receipts without fetching a Comment or parent Task.

These are authored assertions only; their execution is pending the exact-lock dependency repair recorded in `evidence/attempt-03/command-ledger.json`. Earlier preflight snapshots are retained as preparation attempts and used earlier test overlays; they are not the final validation tree. No test pass is claimed yet.

### Historical evidence gaps

`evidence/historical-ledger-gaps.json` audits the immutable prior 25-command ledger (SHA-256 `6cff5aeebb7dc17fc230b4084deb8fa174d52f9e2fe6334143ac8c48353fdf41`). It records 5 absent start timestamps, 25 absent end timestamps, and absent source-revision/input-digest bindings for all 25 entries. Existing cwd values are relative (`.` or `apps/web`) and do not identify the exact worktree. Missing values remain null because the old ledger and retained output cannot establish them; no filesystem mtime was used to invent timestamps.

The final preflight was run in a private composite copy created by `prepare_workspace.py`, with Node 22.22.3/npm 11.6.2 and the exact Web lock. It exited 2 because `vitest` and `tsx` are absent. The preflight performed no network access and directs the repair to DevOps for this validation package only. Raw stdout/stderr, SHA-256 values, start/end UTC, argv, cwd, CPU, RSS, base/tree, overlay, and lock binding are in `evidence/attempt-03/command-ledger.json`.

### Next executable handoff

DevOps should prepare the dependencies for this lock SHA and pinned Node/npm in the recorded private validation copy, then rerun preflight and test discovery. The author will then run the focused adapter suite, full Web suite with one worker/no file parallelism, typecheck, and lint serially; any new implementation counterexample will be returned to L1 before expanding the write scope. After those checks pass, the author will return the resulting exact and append-only command ledger to the original L1 reviewer. QA remains downstream of G5-01/02 closure.
