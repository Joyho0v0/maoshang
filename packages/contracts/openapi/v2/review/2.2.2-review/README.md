# JOYHO-40 G03-L 2.2.2-review local draft

LOCAL_REVIEW_DRAFT; system/API, frontend and Leader acceptance are PENDING.
Promotion is NOT_AUTHORIZED and LB-01 implementation remains PAUSED. Complete
recovery/R-B remains BLOCKED by G03-S02; root lint/G03-S03 is unchanged.

The only operation metadata delta from exact 5758474 / 2.2.1-review is
createTaskV2.locationTemplate = /api/v2/tasks/{id}, generated as
x-location-template by the local builder. info.version is the only other
OpenAPI change. Existing create404, every response/DTO/permission/union and all
other operations remain identical. generate.mjs and client/runtime execution
logic are inherited byte-for-byte; no fallback collection or validator change.

Node 22.22.3 / npm 11.6.2, from repository root:

```bash
node packages/contracts/openapi/v2/review/2.2.2-review/diagnose-g03.mjs --old
# Target RED: exit 1, two valid ordinary/replay create201 controls reach fetch
# but old 2.2.1 client rejects both for missing Location metadata.
node packages/contracts/openapi/v2/review/2.2.2-review/build-joyho-40-review.mjs
node packages/contracts/openapi/v2/review/2.2.2-review/validate-joyho-40-review.mjs
node packages/contracts/openapi/v2/review/2.2.2-review/diagnose-g03.mjs
```

The new diagnostic requires real successful 201 and replay201, preserving original
Task/v1, ETag/Location/requestId/no-store/replay before exercising negatives.
It also preserves create404/403/202 controls. Fetch is controlled: no server or
PostgreSQL integration is claimed. Status remediation belongs to the separately
authorized Chief task; this directory does not fix or accept it.

Sources are the inherited catalog/overlay/base/generator/fixtures plus local
builder/diff/exact/diagnostic scripts. Generated exports must not be hand edited.
The builder rejects Location templates on other operations or different values.
protected-identities.json is generated from all 89 prior OpenAPI files in the
immutable 5758474 Git tree; the exact diff independently re-enumerates that tree.
Old 2.2.1, original 65 files and old bundle history are preserved.

approved-diff.json is a pending authored proposal, not independent approval.
manifest.json binds all source/generated artifact hashes and explicit read-only
inputs; the companion design note is bound by the delivery commit, excluded from
the bundle to avoid self-reference. See
 docs/design/joyho-40-g03-location-contract-change.md for actual command results,
known blockers and acceptance gates. Generic semantic comparator is NOT VERIFIED.
