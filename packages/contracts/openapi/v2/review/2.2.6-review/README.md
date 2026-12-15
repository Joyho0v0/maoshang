## 2.2.6 local review contract

This candidate is derived from the signed `2.2.5-review` artifact. Its only API schema change narrows `DocumentUpdateRequestV2` for `PATCH /documents/{documentId}` / `updateDocumentDraftV2` to a closed object with `title` and nullable `ownerUserId`, requiring at least one property. `overrides`, empty objects, and all other unknown fields are rejected. The operation's CSRF, idempotency, strong `If-Match`, response, ETag, and command recovery contract is preserved.

The contract continues to use the `2.2.5-review` terminal 409 union unchanged. This is a local candidate; the application profile loader remains on `2.2.3-review` until a separate integration package binds the approved client, schema, and runtime validator together. The formal v2 contract and historical artifacts are unchanged.

Regenerate the same-source type definitions, client, validator, bundled runtime document, and manifest with the repository's locked dependencies:

```sh
node packages/contracts/openapi/v2/review/2.2.6-review/generate.mjs --out packages/contracts/openapi/v2/review/2.2.6-review
npm exec -- vitest run tests/contract/v2-review-226-document-patch.test.ts
```
