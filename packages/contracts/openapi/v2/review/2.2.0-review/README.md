# Autoflow v2 `2.2.0-review` candidate

Status: `REVIEW_CANDIDATE`, not `FROZEN` and not runtime accepted.

This directory carries the JOYHO-40 machine-readable candidate for Documents,
Delivery, Tasks, Workbench and the minimum Identity reads. It is an additive
candidate on top of byte-preserved `2.1.1-review`. It does not claim that Stage
8 is accepted, that API routes exist, that a database migration ran, or that a
deployment is authorized.

The candidate contains 93 operations: the 39 preserved v2 operations and 54
JOYHO-40 additions. Every new operationId ends in `V2`. Every new mutation is
listed in `CommandOperationIdV2`, carries a typed command-status success/failure
branch selected by an exact `operationId const`, and declares the authoritative
resource/result href and mutation-effect inventory.

## Authoritative inputs and generated outputs

Authoritative inputs:

- `openapi.2.1.1.yaml` — byte-preserved v2 base, SHA-256
  `98322741f4c304cd4430b011e676bc5bceedf3ce6d41c7b59e865ead559e88db`.
- `joyho-40-operations.json` — method/path/operationId, functional permission,
  resource capability, request/success schema, command recovery and mutation
  effects for all 54 additions.
- `joyho-40-components.yaml` — closed query parameters, DTOs, request schemas,
  Problems, capabilities, transitions, readonly fields and examples.
- `build-joyho-40-review.mjs` — deterministic composition and generation.
- `generate.mjs` — shared types/client/runtime-validator generator.

Generated or composed outputs:

- `openapi.yaml` and dereferenced `document.json`;
- `types.ts`, `client.ts`, `client.mjs`;
- `runtime-validator.ts`, `runtime-validator.mjs`;
- `header-matrix.json`;
- `fixtures.json`, whose JOYHO-40 examples are explicitly marked `FIXTURE`;
- `consumer-inventory.json`, including a row for every mutation effect;
- `approved-diff.json`;
- `manifest.json`, which binds every source/output hash and the two authoritative
  design/task-package documents into one bundle digest.

Do not hand-edit generated outputs. Change the operation catalog or component
overlay, then rebuild.

## Reproducible build and validation

Use the repository-pinned Node/npm versions and installed lockfile:

```bash
export PATH=/home/dongli911/.nvm/versions/node/v22.22.3/bin:$PATH
npm ci
node packages/contracts/openapi/v2/review/2.2.0-review/build-joyho-40-review.mjs
node packages/contracts/openapi/v2/review/2.2.0-review/validate-joyho-40-review.mjs
```

The build fails before generation if the v1 OpenAPI/types/client hashes or the
2.1.1 v2 base hash differ. The validation gate performs:

- strict OpenAPI 3.1 meta-schema validation;
- 39 old-operation path object identity and operationId preservation;
- exact new mutation-to-`CommandOperationIdV2` and command result binding;
- typed 400/409/412/422 and header matrix checks;
- cursor/filter/sort/page contract checks;
- manifest and bundle digest verification;
- positive/negative runtime fixture validation;
- generated-client reject-before-fetch verification;
- fresh regeneration and TypeScript compilation.

The root v1 gates remain applicable and must still pass:

```bash
npm run lint:openapi
npm run contract:breaking
```

The repository's generic v2 comparator can also be run:

```bash
./node_modules/.bin/tsx packages/contracts/openapi/breaking-gate.ts \
  packages/contracts/openapi/v2/review/2.2.0-review/openapi.2.1.1.yaml \
  packages/contracts/openapi/v2/review/2.2.0-review/openapi.yaml
```

At this revision it is conservative: it reports that a command-status `oneOf`
option was added without a disjointness proof. It cannot consume the
`operationId const` discriminator proof and `approved-diff.json`; therefore its
raw result must be reported as `NOT VERIFIED by generic comparator`, not as a
pass. `validate-joyho-40-review.mjs` supplies the candidate-specific exact proof
that old path operations are unchanged and that every added success/failure
branch is disjoint by operationId.

## Version, pagination and error contract

- Base path is `/api/v2`. There is no v1/v2 fallback.
- Strong ETags remain `"v{version}"` with regex `^"v[1-9][0-9]*"$`.
- Lists use `page[size]` (default 20, maximum 100), opaque `page[after]`, and
  `{data,page:{nextCursor,hasNext}}`.
- Multi-value filters use repeated query parameters. Unknown or duplicate
  single-value filters/sorts are `400 VALIDATION_FAILED` with
  `meta.kind=VALIDATION` and typed `meta.violations[]`.
- Cursors bind version, operation, resource, organization, scope fingerprint,
  authz version, normalized filter, sort, page size and final tuple.
- Stale `If-Match` is only `412 PRECONDITION_FAILED`; 409 is reserved for
  state, dependency, uniqueness, downstream fact, idempotency or file-ready
  conflicts. Business-rule validation is `422 BUSINESS_RULE_VIOLATION`.
- Successful command recovery uses `X-Command-Operation` plus
  `/api/v2/commands/status`. A later refetch failure never changes a successful
  command into a failed command.

## Closed domain surfaces

Documents expose global and order-scoped lists, detail, versions, activity,
relations and explicit lifecycle commands. Document files are not manually
attached: only the render worker may link `RENDERED_OUTPUT`; the response tuple
is fixed to `DOCUMENT/RENDERED_OUTPUT`. The DTO exposes a Files-owned status
href and a download-intent href, never an object key or permanent URL.

Delivery exposes activity, explicit reason-bearing reassignment, milestone and
exception commands, correction/reopen (not arbitrary business rollback), and
evidence attach/detach. Its response union fixes MILESTONE to
`DELIVERY/MILESTONE_EVIDENCE` and EXCEPTION to
`DELIVERY/EXCEPTION_EVIDENCE`.

Tasks expose `completionMode=MANUAL_ACTION|SOURCE_EVENT`; create forbids
`dependencyIds`, so dependency edges can only be changed by the separately
authorized dependency commands. They expose closed `readonlyFields` and the
complete dependency set as a `VISIBLE|REDACTED` union. REDACTED dependencies expose only
`visibility` and `blocking`. Activity uses shared `ActivityPageV2`; comment
attachment detach returns authoritative `TaskCommentV2`, and attachment tuples
are fixed to `TASK/COMMENT_ATTACHMENT`.

Workbench is one atomic `getWorkbenchSummaryV2`. A dependency failure fails the
request; a successful response omits an entire section only when the actor lacks
its capability. The top level requires `generatedAt/asOf/timeZone/appliedScope`.
Documents expose `reviewPending/renderFailed/recentlyIssued`, deliveries expose
`blocked/milestonesDue/openExceptions`, and tasks expose
`today/upcoming/overdue/unassigned`. Every bucket is `{count,items}` and is
capped at 20 cards; authorized empty sections include every bucket with zero
count and an empty item list.

Identity v2 adds only organization tree projection, organization user list and
a `roles/groups/dataScopes` grantable access catalog read. Grantable items are a
closed union: allowed means `grantable=true,denialReason=null`; denied means
`grantable=false` with a required closed denial reason. The tree is a
topologically ordered `nodes[]`
projection with `parentId`, `path` and `depth`, avoiding a recursive schema while
remaining unambiguous. Existing user get/create/role/scope/disable operations
and Audit remain explicit `/api/v1` routes in this release. Fallback is forbidden.

## Files ownership and security boundary

Files remains the sole owner of `files.file_link`. This candidate never creates
or names a second `resource_link` table. New aggregate root types are closed to
`DOCUMENT | DELIVERY | TASK`; purposes are closed to
`RENDERED_OUTPUT | MILESTONE_EVIDENCE | EXCEPTION_EVIDENCE |
COMMENT_ATTACHMENT`.

Business commands call `linkFile`/`unlinkFile` in the locked aggregate
transaction. Callers never write the Files table. Files re-resolves the current
parent before link, unlink and download authorization; owner/group values in a
link are not authority. Missing, cross-organization, empty-GROUP_SET or
out-of-scope resources are hidden 404. A visible non-AVAILABLE file is
`409 FILE_NOT_READY`. The authorization check is repeated before returning a
new short-lived download intent, which the consumer must request again after
expiry or any failed transfer.

Unlink requires the domain mutation permission and a reason, appends audit and
cannot delete the file object or immutable business history. Issued document
render output is non-retractable. Reassignment-race, multi-link visibility,
cross-organization, empty scope, audit failure, idempotent replay and rollback
remain required implementation tests; none is claimed as executed here.

## Review boundary

`manifest.json` intentionally records:

- `stage8Status = NOT_ACCEPTED`;
- `frontendTargetedReview = PENDING`;
- `runtimeRoutes = NOT_IMPLEMENTED`;
- `databaseMigration = NOT_EXECUTED`;
- `deployment = NOT_AUTHORIZED`.

The candidate can become jointly frozen only after the frontend architect
reviews the exact carrier revision and manifest bundle digest. Development also
remains gated on Stage 8's accepted exact revision and a mergeable GitHub
delivery vehicle.
