## FE39-Q A4 CommandStatus 401 修复

本交付仅把 `getCommandStatusV2` 的 operationId、Retry-After 和 Content-Location 成功响应语义限制到 HTTP 200。OpenAPI、validator、锁文件、产品路由与服务端实现没有变化。

### 冻结输入

- Registered source commit: `1fd1349743f7e277e4b9654b80aa05884aa48d42`
- OpenAPI: `packages/contracts/openapi/v2/openapi.yaml`, SHA-256 `98322741f4c304cd4430b011e676bc5bceedf3ce6d41c7b59e865ead559e88db`
- Original frozen TS/MJS digests are retained in `manifest.json` under `originalFrozenClientDigests`, attributed to the registered source commit above.
- Corrected client TS SHA-256: `43d37a20ff39997d25e077f634ce43d333d64c95f3ac3859f3528bd76f5fdec0`
- Corrected client MJS SHA-256: `60e04295009496610a931aab8fa37a1c4ce17af3cf9d0605d6b5abaebbaa8e28`

### Replaying

Run the checked in, dependency-free behavior harness:

```sh
node docs/delivery/fe39-q-a4/replay-command-status.mjs
```

It exercises both 401 Problem codes, mismatched Problem status and request ID, and positive/negative HTTP 200 controls against the generated MJS. The project Vitest regression uses the actual runtime validator and the TypeScript client:

```sh
npm run test -- tests/contract/v2-inventory-receivables-candidate.test.ts
```

To install the existing lock offline and regenerate twice with the pinned Node `22.22.3` / npm `11.6.2` toolchain:

```sh
npm ci --offline --ignore-scripts --no-audit --no-fund
node packages/contracts/openapi/v2/generate.mjs --out /tmp/fe39-q-a4-gen-a
node packages/contracts/openapi/v2/generate.mjs --out /tmp/fe39-q-a4-gen-b
for file in types.ts client.ts runtime-validator.ts client.mjs runtime-validator.mjs document.json; do
  cmp "/tmp/fe39-q-a4-gen-a/$file" "/tmp/fe39-q-a4-gen-b/$file"
  cmp "/tmp/fe39-q-a4-gen-a/$file" "packages/contracts/openapi/v2/$file"
done
npm run test -- tests/contract/v2-inventory-receivables-candidate.test.ts tests/contract/v2-formal-promotion.test.ts
```

The six generated outputs matched byte-for-byte across both clean runs and the checked-in files. The OpenAPI, document, generated types, and runtime validators are unchanged; the formal manifest records the corrected TS and MJS digests while preserving the original frozen hashes and source commit.

### Acceptance evidence

- Node `22.22.3` / npm `11.6.2`, offline lock install: passed (285 packages, install scripts disabled).
- Two official clean generations and six-file comparisons: passed.
- `npm run test -- tests/contract/v2-inventory-receivables-candidate.test.ts tests/contract/v2-formal-promotion.test.ts`: passed, 17 tests.
- `node docs/delivery/fe39-q-a4/replay-command-status.mjs`: passed.
- Targeted ESLint: passed after correcting two unused destructure bindings.
- Generator and both generated client formats contain the same HTTP 200 guard.
- Frozen OpenAPI and runtime-validator sources are unchanged.
- The targeted regression runs the actual runtime validator and covers both legal 401 variants, complete Problems and headers, correlation IDs, wrong schema/status/ID negatives, separate 200 guards, and 404/502/503 controls.
