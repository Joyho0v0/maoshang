## Candidate intake stop report

This bounded evidence pass is stopped at the I1 diagnostic-capture gate. No
production implementation, frozen client, old test/oracle, package/lock file,
page, global configuration, or old evidence was changed.

### Bound input and test overlay

- Worktree branch: `agent/web/joyho-114`.
- Bound starting candidate: `6ffed7e8b54beead16e0441b2bff536a7c4e4303`.
- The only code commit in this pass is `587868c`, which appends the same
  F4-I1-D1..D4 fixture/helper/assertion block to
  `apps/web/src/core/session-runtime.test.ts`.
- The overlay is recorded at `test-overlay.diff` and was applied to two
  task-owned source copies derived from production subjects `33fd507...` and
  `682db1b...`. The source copies are not shared worktrees or shared refs.

### Preflight result

The actual-root preflight passed: Node `22.22.3`, npm `11.6.2`, default stack
`8192` KiB, requested/observed CPU affinity `[0, 1]`, available memory above
the 10 GiB floor, and collector wrapper exit `0` with no collection errors.
The collector metadata and raw stream are retained under `preflight/`.

### Blocking capture result

The first subject diagnostic command did not reach Vitest tests. The collector
was invoked with the diagnostic repository root as its child cwd, while the
Vitest command requires the copied `apps/web` cwd. Vitest therefore resolved
the parent worktree config and stopped at startup with `ERR_MODULE_NOT_FOUND`
for `vitest`; no D1-D4 assertion result or test-statistics JSON was produced.

The real failed collection is retained at
`evidence/i1/subject-33fd/i1-subject-33fd-red.json` and its raw log. Its
recorded facts are: diagnostic source revision
`73b14fa475f8a6140d60d9fc6a0ed0b23043bb50`, child exit `1`, wrapper exit `1`,
observed CPU affinity `[0, 1]`, peak group RSS `103145472` bytes, and
`statistics: null` because the command terminated during startup. This is a
harness/collection failure, not a product RED, and is not being counted as an
I1 signature.

Per the activation stop rule, no retry was made, no production fix or
expectation change was attempted, and I2/I3/I4 evidence was not manufactured.
The issue remains in the existing implementation hold; this pass has no
candidate final/parent/tree to submit for acceptance.
