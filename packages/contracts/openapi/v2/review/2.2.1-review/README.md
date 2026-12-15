# JOYHO-40 G03-C 2.2.1-review local draft

This directory is a **LOCAL_REVIEW_DRAFT**, pending independent system/API review,
frontend targeted compatibility review and Leader acceptance. It is neither a
released version nor a promotion/replacement of the accepted 2.2.0-review history.
LB-01 implementation remains paused; no runtime, database, QA or LB-02 activation
is authorized by this bundle.

The only operation semantic delta is `createTaskV2.responses.404`, mapped to the
existing `Problem404Mutation`. DTOs, permissions, other operations and command
recovery unions are unchanged. The same `RESOURCE_NOT_FOUND`, `retryable=false`,
closed Problem404 and mutation headers apply. Success ETag/Location are forbidden
on the rejection. The existing create FAILED recovery branch already admits 404.

Sources are the inherited catalog, overlay, base OpenAPI and generator. Only
`createTaskV2.notFoundResponse=Problem404Mutation` opts into the new mapping;
the builder rejects that field on any other operation. All exported artifacts
are generated. Local fixture/diagnostic sources are `g03-fixtures.mjs`,
`diagnose-g03.mjs` and `validate-g03-diff.mjs`.

Use Node 22.22.3/npm 11.6.2 from this repository root:

```bash
node packages/contracts/openapi/v2/review/2.2.1-review/diagnose-g03.mjs --old
# Expected target RED, exit 1: valid request reaches fetch, Undeclared HTTP status 404.
node packages/contracts/openapi/v2/review/2.2.1-review/build-joyho-40-review.mjs
node packages/contracts/openapi/v2/review/2.2.1-review/validate-joyho-40-review.mjs
node packages/contracts/openapi/v2/review/2.2.1-review/diagnose-g03.mjs
```

These are generated-client/validator diagnostics with controlled fetch responses,
not HTTP server or PostgreSQL integration. `manifest.json` records new hashes,
previous candidate identity, readonly business/governance inputs and pending
acceptance. `protected-identities.json` binds every pre-existing tracked OpenAPI
file to the exact review branch base; verification rejects missing, modified or
extra protected files. `approved-diff.json` is an authored change proposal for
review, not independent approval. Generic semantic comparator is NOT VERIFIED;
exact structural equality is the compatibility proof used for this narrow delta.

See `docs/design/joyho-40-g03-create-404-contract-change.md` for the task boundary,
actual RED/GREEN evidence and independent acceptance gates. That note is bound by
the delivery commit, not included in the bundle to avoid digest self-reference.

Known pre-existing baseline gap: both 2.2.0 and this draft reject a valid create
201 with `201 Location must identify this operation collection and body id`,
because createTaskV2 has no generated locationTemplate. TaskV2 schema and declared
headers are valid; the error is in inherited client metadata/runtime interaction.
201 positive client acceptance is NOT PASSED. The diagnostic proves unchanged
behavior, including the replay-header variant; it does not repair or conceal the
gap. Fixing it requires separate explicit scope/acceptance. This draft's only
semantic change remains create404.
