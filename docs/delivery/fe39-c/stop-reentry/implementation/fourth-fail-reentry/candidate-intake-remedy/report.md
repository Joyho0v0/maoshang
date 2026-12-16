## JOYHO-114 bounded evidence completion

This append-only package records the newly authorized D1–D4 test overlay, I2 corrections, I3 observer build and same-artifact boundary check, and I4 historical phase ledger. The four prior implementation failures, the earlier D1 assertion change, and the stop-automatic-rework history remain intact. No production runtime or cache implementation was changed in this package.

### Inputs and changed surface

- Work began from `db7ed288f8c20351b11a704167cae1658a237900` on `agent/web/joyho-114`; the required ancestor remains in history.
- The behavior subject was `33fd507f586cabad37b359a9b24e4467d825ff14`; the candidate production source was `682db1b216fb5438e0b01580690070f57bc8a928`. Both are represented by task-owned diagnostic copies with source trees, file hashes, config and lock identities in `evidence/reentry-2026-12-10/i1/overlay-manifest-r4.json`.
- The same D1–D4 test overlay is bound to `d3b81816c9d60026ffc31c6a36ee85f95888d5ab` / tree `5f27074dc45edf51b8114e5a861832f588dd4ddf`, SHA256 `28e92133f6424f512f312609343f7548fe7a1b0ebbf9e570aac5acc89bc72647`.
- The only application test file in the overlay is `apps/web/src/core/session-runtime.test.ts`. The separately authorized collector fix is commit `badf890d558dcecb29114f1a205987f5a8bd935f`, which imports upstream fix `22be552dfdbc3ded6b9449df79bd232600664145` for `capture.py` and `test_capture.py`. No product runtime, cache, client, adapter, package/lock, page, or global configuration was changed.

### I1: observed D1–D4 RED and GREEN

The single appended test block captures full independent pending-command snapshots, original request intent, every actual request, response/error and the per-obligation actual/expected result before assertions. It classifies the real POST/GET traffic and preserves absent fields distinctly from values.

| Signature | Subject 33fd | Candidate 682 | Actual requests in each run |
| --- | --- | --- | --- |
| D1 status read rejects with `ApiProblemError` 503 after deadline | 12/14 obligations pass; deadline error and terminal state/problem fail | 14/14 pass | 1 initial POST, 1 status GET |
| D2 sleep rejects after deadline | 12/14; same two deadline obligations fail | 14/14 pass | 1 initial POST, 1 status GET |
| D3 replay fulfils 201 after deadline | 12/14; same two deadline obligations fail | 14/14 pass | 1 initial POST, 1 status GET, 1 replay POST |
| D4 replay fulfils 202 after deadline | 12/14; same two deadline obligations fail | 14/14 pass | 1 initial POST, 1 status GET, 1 replay POST |

Each signature has zero unexpected hydration or other GET requests. Vitest's filtered RED result was 4 failed selected cases / 38 filtered skips (42 total); GREEN was 4 passed selected cases / 44 filtered skips (48 total). Those case totals are separate from the 14 sub-obligations recorded for each signature. The subsequent unfiltered focused runtime file passed 48/48 with no skips. Full per-phase snapshots, request payloads and check values are preserved in the RED/GREEN logs and summarized in `evidence/reentry-2026-12-10/i1/i1-red-green-acceptance.json`.

Collector regression for the imported fix passed 7/7. Its child run was captured at 2026-12-10T14:40:24Z–14:40:25Z with exit 0, CPU affinity `[0,1]`, peak process-group RSS 31,744,000 bytes and verified raw SHA256. Earlier capture/overlay harness failures remain separately recorded; none is recast as behavior RED.

### I2: E1–E6 append-only corrections

`evidence/reentry-2026-12-10/i2/i2-correction-ledger.json` records the original file revision, path, bytes, SHA256 and Git blob for each corrected source, together with authenticated source identities and the corrected facts. It separates the erroneous Leader run ID from the later typo, corrects the R1 author attribution, separates the A-run session/cache-harness/v2 observations, and keeps exposed counts distinct from unknown exits. No original correction, metadata, Review evidence, or prior run record was edited.

### I3: candidate production module graph and boundary

The observer build used the frozen 682 production app source and the same verified diagnostic inputs; collector execution source revision/tree and application source revision/tree are listed separately. The observer captured 44 chunks, 1 asset and 390 `chunk.modules` rows. It observed the formal v2 client/document and v1 raw OpenAPI module, while the review package, Stage9 review adapter/fixtures and recovery fixture modules were absent. `stage9-contract.ts` remained only as the allowed 921-byte mutation rejection list, with its other exports removed.

The output contained 47 files (2,384,354 bytes), each with a SHA256 in `evidence/reentry-2026-12-10/i1/build/i3-observer-artifact-ledger.json`. The production boundary script passed against that exact output directory: “Production UI harness boundary passed: 47 bundle files checked.” The observer build child/wrapper exit was 0 with peak group RSS 945,491,968 bytes. Generated dist output is not committed. Earlier observer setup failures are retained as separate attempts.

### I4: historical phase ledger and remaining limits

`evidence/reentry-2026-12-10/i4/i4-phase-ledger.json` carries the authenticated 52 selected messages as 26 call/result pairs from author run `01a256f0-44bf-771d-ae9d-03ca27ed5e43`. It is not represented as a complete run transcript. The ledger preserves the missing-Ajv result (4 files, 1 FAIL / 76 PASS, numeric exit unknown), dependency installation and recovery, c488 and 682 source transitions, early and final test/build/boundary phases, both file-manifest phases, and the later deletion of 18 earlier evidence paths.

Three old raw outputs (typecheck, lint and boundary) have separately verified byte-identical candidates; the ledger identifies them as equivalent bytes, not as restoration of their deleted original paths. Other absent raw data, unexposed numeric exits, cwd and resource measurements remain missing or unknown. No historical execution was rerun or backfilled.

### Verification boundary

The full Web suite, typecheck and lint were not rerun for this evidence-only package. This package adds the required targeted RED/GREEN, unfiltered focused runtime run, candidate observer build and boundary check. It does not claim an independent implementation Review, QA, real API/PG/browser/E2E, deployment, migration, or business acceptance. I4's historical gaps and the prior four implementation FAILs remain visible for the next Leader decision.

`git diff --check` reports trailing whitespace on three lines in the preserved `i1-red-33fd-20261210-retry1.log`. That is an original harness-failure raw log, so its bytes were kept unchanged; no other whitespace findings were reported.

The package index binds the committed contents and their file hashes. The final branch commit, its parent and tree are reported separately in the issue reply after indexing.
