import type { V2RuntimeValidator } from './web-contract-runtime';

interface V2Operation {
  readonly operationId: string;
  readonly method: string;
  readonly path: string;
  readonly parameters?: readonly { readonly name: string; readonly in: string; readonly required?: boolean; readonly schema?: Readonly<Record<string, unknown>> }[];
  readonly requestSchema?: string;
}

interface V2ClientInput {
  readonly pathParams?: Record<string, string>;
  readonly query?: Record<string, string | number | boolean | readonly (string | number | boolean)[] | undefined>;
  readonly headers?: Record<string, string>;
  readonly body?: unknown;
}

interface V2ClientResponse<T> {
  readonly status: number;
  readonly data: T;
  readonly headers: Record<string, string>;
}

interface GeneratedV2ClientLike {
  call<T>(operationId: string, input: V2ClientInput): Promise<V2ClientResponse<T>>;
}

// The generated v2 JavaScript client is a frozen runtime artifact. Its type-only
// TypeScript companion imports AJV from the contracts package directory, which
// is outside the web package's node_modules boundary. Consuming the emitted
// client keeps its request/response semantics while the validator is supplied
// by the web-owned bridge.
// @ts-expect-error The frozen emitted client has no declaration file by design.
import { GeneratedV2Client as GeneratedClient, operations as generatedOperations } from '../../../../packages/contracts/openapi/v2/client.mjs';

export const operations = generatedOperations as Record<string, V2Operation>;
export type V2OperationId = keyof typeof operations;

export class WebGeneratedV2Client {
  private readonly client: GeneratedV2ClientLike;

  constructor(options: { readonly baseUrl: string; readonly validator: V2RuntimeValidator; readonly fetch: typeof globalThis.fetch }) {
    this.client = new GeneratedClient(options) as GeneratedV2ClientLike;
  }

  call<T>(operationId: V2OperationId, input: V2ClientInput): Promise<V2ClientResponse<T>> {
    return this.client.call<T>(operationId, input);
  }
}
