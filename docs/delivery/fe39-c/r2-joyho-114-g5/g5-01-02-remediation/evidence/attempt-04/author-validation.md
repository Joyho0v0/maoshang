## G5-01/02 author validation

Run `01a26852-c946-7326-a7ce-6db69b8c94c0` validated the remediation on the signed application base `17d66394a1ed13c4ddf6f0973922a2a4986bf55f` (base tree `8039ea16ce5f841084ff2e25f24947f3294d1459`). The prepared attempt-03 copy originally represented composite tree `650ce5b9bb8bd719314656da6a1653cd57d9d482`. The final test-only correction produced validation tree `87746a9f61d41eba1ce0b5a0041f67b198988791`; `apps/web/src/core/stage9-review-adapter.test.ts` SHA-256 is `76aabc45c1c09719b59ab050e04cc3eb6ee3fc2a1a16f7b786dfc76df218283c`.

The correction adds the required ETag to the successful DocumentVersion GET fixture and counts the CSRF GET separately from command-status GETs. It keeps the assertions that DocumentVersion uses its own GET and TaskComment recovery does not fetch a Comment or parent Task. The correction patch SHA-256 is recorded in `retry-02-test-correction.patch` and the command ledger.

### Invocation and assertion corrections

The first attempt-04 wrapper invocation passed npm's `--` as a separate argument to `prepare_workspace.py --run`; argparse consumed it as its own terminator. Both Vitest commands exited 2 before starting. Typecheck and lint did run and exited 0. Their original commands and raw outputs remain in `command-ledger.json` and `raw/`.

After correcting the wrapper, `retry-01` executed all requested checks. Target and full Web tests each found the same three new assertion issues (DocumentVersion fixture omitted required ETag; TaskComment GET count included CSRF). The other 1006 Web tests passed; typecheck and lint exited 0. This was a test fixture/assertion correction, not a reproduced product behavior failure. The full raw outputs remain in `retry-01/`.

### Final serial validation

The final `retry-02` run used Node 22.22.3, npm 11.6.2, CPU affinity `[0,1]`, Vitest single worker, and the exact prepared dependencies. Target test, full Web tests, typecheck, and lint ran serially from the private validation copy. Start/end UTC, argv, cwd, lease generation, exit status, CPU, peak RSS, output hashes, and raw stdout/stderr are recorded in `retry-02/command-ledger.json` and `retry-02/raw/`.

| Command | UTC start–end | Result | Peak RSS |
| --- | --- | --- | ---: |
| `npm --prefix apps/web test -- src/core/stage9-review-adapter.test.ts --maxWorkers=1 --no-file-parallelism` | 2026-12-12 03:56:25–03:56:49 | 1 file, 662/662 passed; 0 skipped | 564,888 KiB |
| `npm --prefix apps/web test -- --maxWorkers=1 --no-file-parallelism` | 2026-12-12 03:56:50–03:57:38 | 46/46 files, 1009/1009 passed; 0 skipped | 562,320 KiB |
| `npm --prefix apps/web run typecheck` | 2026-12-12 03:57:38–03:58:01 | exit 0 | 3,129,368 KiB |
| `npm --prefix apps/web run lint` | 2026-12-12 03:58:01–03:58:05 | exit 0 | 566,692 KiB |

All values in the ledger use UTC with sub-second precision. Exact test and lock hashes, and the candidate tree, match before and after the final run. The highest observed process-group RSS was 3,129,368 KiB, below the 4 GiB limit. No production code, lock, configuration, generated contract, or frozen oracle changed.

The prior historical ledger remains unchanged. Its five absent start times, 25 absent end times, and unavailable original source/input bindings remain recorded as missing; this attempt supplies a complete new execution ledger rather than inferring historical values. Earlier G1–G4/I3 evidence and four historical FAIL outcomes are unchanged.

This is author self-validation for G5-01/02. It requests original L1 review; it does not start QA or claim final C acceptance.
