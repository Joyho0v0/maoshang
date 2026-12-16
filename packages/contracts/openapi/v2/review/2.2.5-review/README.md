## 2.2.5 local review contract

This candidate is derived byte for byte from the signed `2.2.4-review` contract except for the local `ProblemTerminal` union and the candidate version/description. `Problem409` and `Problem409Joyho40V2` remain unchanged and are accepted by one `anyOf` member inside the existing outer `oneOf`.

The candidate is selected only for the `JOYHO40_LOCAL` API profile. It does not change the formal v2 contract.

Regenerate the same-source type definitions, client, validator, bundled runtime document and manifest with the repository's locked dependencies:

```sh
node packages/contracts/openapi/v2/review/2.2.5-review/generate.mjs --out packages/contracts/openapi/v2/review/2.2.5-review
npm exec -- vitest run tests/contract/v2-review-225-command-status.test.ts
```

The regression covers `FILE_NOT_READY` and `IDEMPOTENCY_KEY_REUSED` through the generated client and server response validator, both original single-source 409 forms, and malformed metadata/status negatives.
