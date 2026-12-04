## DLV-READ-01 delivery ledger

### Scope and exact input

- Business base: `f87d171f2bb9cbf2256015a05197e7cf5ac8ad38`, tree `a15ced9a89ca7aac07389e3322f65d2e4187a0c6`, parent `d8f8b908ef3fd0a447ececa1ea28528b36034c06`.
- Implementation commit: `88868f53421194b3f6af279a4a2ee825f7366a14`; it preserves the f87 parent and contains only the three code/test paths. This ledger is the fourth and final authorized path.
- Signed inputs: `e758991` Delivery profile/design, independently accepted by `1d8e1a9`; data-owner ACK `01a24170-05cb-742b-a79f-04c4534d4945` / run `01a2416b-4f14-7dec-a9e7-99d653579d55` was accepted as `PRODUCER_PROFILE_ACK_ACCEPTED`. No producer implementation is claimed.
- Final allowed paths are exactly this ledger, `apps/api/src/modules/operations/delivery/infrastructure/postgres-delivery-snapshot.reader.ts`, `tests/unit/operations/delivery-snapshot-reader.test.ts`, and `tests/integration/delivery-snapshot-reader.integration.test.ts`. No port, service, domain, controller, module wiring, migration, schema, contract, dependency, lockfile, runner, Web, Worker, or generated artifact changed.

### Implementation

`PostgresDeliverySnapshotReader` receives a required caller-owned `PoolClient` and performs four sequential parameterized reads: the trusted organization/delivery header with `FOR UPDATE`, then all milestones, all exceptions, and all events. It never opens/releases a connection or starts/commits/rolls back a transaction and issues no business DML.

The adapter validates and maps the signed `JOYHO40_DELIVERY_FACT_V1` profile. It requires exactly one `DELIVERY_FOB_CAPTURED` row, preserves the opaque Orders `sourceId`, `sourceVersion`, source event identity, and original JSON timestamp string, and excludes the capture row from domain events. Normal events retain the six signed fields and are sorted by safe event version with stable row-id tie breaking. Organization, delivery, order, source, payload, row, version, profile, and event identity mismatches fail closed as the existing 500 `INTERNAL_ERROR`; a query-thrown `DomainProblemError` is rethrown unchanged.

Database timestamptz values are explicitly projected as UTC six-digit microsecond text (`DLV_PG_TEXT_US_V1`); nulls remain null. JSON timestamps are validated without millisecond round-tripping, non-zero sub-microsecond tails are rejected, and the FOB timestamp is checked against the first milestone at exact microsecond precision. Header bigint text uses `DLV_COMMAND_SAFE_VERSION_V1` and accepts only `1..9007199254740990`; event versions must be safe, unique, and no greater than the header. The existing `Delivery.fromSnapshot` remains the domain validator before the existing prepare path performs authorization, version, and mutation proposal work.

The unit suite uses a scripted `PoolClient` only to control result rows; it does not claim SQL execution. It covers independent hand-authored PLANNED and TWO_EVENTS snapshots, the real reader plus existing application/domain prepare path, parent lock/query order and no-DML controls, wrong organization, missing/duplicate/unknown capture/profile, OPEN HIGH exception, payload identity drift, offset timestamp preservation, unsupported exception/milestone states, unsafe bigint, duplicate event versions, and preservation of a classified error.

The integration asset seeds the signed four-table fixture in a caller transaction and exercises the real reader when the separately authorized N02 runner/PG16 environment exists. It was not executed in this delivery: `DATABASE_URL` was unset and no PostgreSQL, SQL, HTTP, browser, migration, or runner operation was started.

### RED → GREEN and gates

All commands below used `/home/dongli911/.nvm/versions/node/v22.22.3/bin` with Node `v22.22.3`, npm `11.6.2`, the original lockfile, and run-owned cache/tmp paths under `/media/dongli911/Software2/ZhuYunhao/dlv-reader-01a24173-a3c0-7462-9f5f-8fb9d9e917e6`. The run root was mode `0700`, uid `1000`, device `2065`, non-symlink; the recorded free space was `569701261312` bytes. `DATABASE_URL=UNSET`, no `NODE_OPTIONS`, and the product default stack was used.

- Correct baseline RED: an exact f87 archive with only the new unit test overlaid, `vitest run tests/unit/operations/delivery-snapshot-reader.test.ts --maxWorkers=1 --no-file-parallelism --reporter=verbose`; exit `1`, failed suite `ERR_MODULE_NOT_FOUND` for the not-yet-present reader, tests `0`. Log SHA-256 `4e30f61df6373b343f5c9a6b6ba4398a866e691e8ce6ffdb18050e1646745ba3`.
- GREEN targeted reader/application/domain run: the same worker/no-file-parallelism command over the three unit files; exit `0`, test files `3`, tests `63`, skipped `0`. Log SHA-256 `f6400b382eef3384674ca1338e3c075ff7ba2302d46cab34de59aebd26e07da9`.
- `npm run typecheck:node`: exit `0`; log SHA-256 `6238b2db3a69c14a5543ca478cd17ecfac715517edcd275d4495a4f00eadc442`.
- `npm run build:node`: exit `0`; log SHA-256 `83f075b10ca4b049f6222c517decd72ce9a2540acd20aa07b944aa36f8f6dda6`.
- Targeted ESLint with the approved single `--max-old-space-size=8192` tool invocation over the three new source/test files and `--max-warnings=0`: exit `0`; log SHA-256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`.
- `git diff --check`: exit `0`; log SHA-256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`.
- Real integration/PG16, N02 single-file bootstrap, lock/barrier, SQL catalog, HTTP/session/CSRF, producer, persistence, and independent QA evidence: `NOT VERIFIED` by authorization boundary, not a conditional-skip PASS.

### Protection and handoff

The protected f87 source tree, 142-contract set, three artifact identities, historical migrations 001–018, lockfile, existing Delivery domain/ports/service/tests, and `.multica/` runtime material were not modified or added to the commit. No external worktree, profile, credential, shared ref, daemon, database, or deployment was used. The delivered state is `AUTHOR_READY_FOR_REVIEW`; it is not an independent code review, QA acceptance, producer implementation, runner/PG acceptance, public API, or complete Task6/7 vertical-slice acceptance.
