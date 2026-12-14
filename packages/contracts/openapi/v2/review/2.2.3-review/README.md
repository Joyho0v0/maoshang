# JOYHO-40 G03-T 2.2.3-review local draft

LOCAL_REVIEW_DRAFT; system/API, frontend and Leader acceptance are PENDING.
Promotion is NOT_AUTHORIZED and implementation remains PAUSED. Full R-B/consumer,
root lint/G4 and database gates are independent; no production or QA activation.

From exact 6531fb7 / 2.2.2-review, OpenAPI changes only info.version. All wire
paths/components/responses/permissions/unions and all 93 operation metadata remain
identical, including create404 and the exact Task create Location template.

The local generator bundles an internal-ref validation document and dereferences
an explicit clone for the original type view. Every schema remains registered
by the unchanged runtime validator. Full re-expansion must equal the previous
semantic document after normalizing only info.version; types.ts stays byte equal.
TS/JS client execution changes only the entire getCommandStatusV2 success block's
HTTP200 guard. Global Problem/status/requestId/header rules and all 200 checks
remain. No schema trimming, AJV option, dependency, stack or protocol change.

Use Node22.22.3/npm11.6.2, original lock, remove DATABASE_URL and NODE_OPTIONS:

```bash
node packages/contracts/openapi/v2/review/2.2.3-review/diagnose-status.mjs --old
# Expected target RED: eight valid controls reach fetch once; old candidate fails.
node packages/contracts/openapi/v2/review/2.2.3-review/build-joyho-40-review.mjs
node packages/contracts/openapi/v2/review/2.2.3-review/validate-joyho-40-review.mjs
node packages/contracts/openapi/v2/review/2.2.3-review/diagnose-status.mjs
node packages/contracts/openapi/v2/review/2.2.3-review/diagnose-g03.mjs
```

Actual generated client/validator must pass all eight status positives before 31
exact protocol/schema negatives. Additional declared status errors and their
headers have separate controls. diagnose-g03 retains 38 Location/create controls.
These controlled-fetch diagnostics are not HTTP/PG/command facts acceptance.

Sources include inherited catalog/overlay/base, local generator/build/exact/diff,
g03-status-fixtures.mjs and diagnostics. Exported artifacts must not be edited by
hand. approved-diff is an authored pending proposal, not independent approval.
The manifest binds all source and generated digests; protected identities and
an independent exact Git tree enumeration preserve all 113 existing contracts.
Old 2.2.2/2.2.1/2.2.0/formal/v1 history is read-only.

See docs/design/joyho-40-g03-status-contract-change.md for actual RED/GREEN,
consumer boundary, failures, hashes and independent acceptance gates. The note
is commit-bound, outside the bundle to avoid self-reference. Generic semantic
comparator remains NOT VERIFIED; formal identity does not substitute for it.

status-baseline-red.json and status-candidate-green.json are captured foreground
command output inputs, not simulated API responses or Chief experiment results.
The former retains original capture paths/stacks; the latter is reproduced by
the exact validator on each real candidate run, including fresh archives. Both
are hashed in the bundle. They do not represent independent acceptance.
