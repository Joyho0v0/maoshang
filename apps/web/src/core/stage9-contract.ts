import {
  operations as candidateOperations,
  type OperationInputMap,
  type OperationResponseMap,
} from '../../../../packages/contracts/openapi/v2/review/2.2.5-review/client';
import candidateCatalog from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/joyho-40-operations.json';
import candidateDocument from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/document.json';

import type { ApiRequest, HttpResponse, SucceededReceipt } from './types';

type CandidateOperation = {
  readonly operationId: string;
  readonly method: string;
  readonly path: string;
  readonly permission?: string;
  readonly parameters?: readonly CandidateParameter[];
  readonly requestSchema?: string;
  readonly responses?: Readonly<Record<string, { readonly schema?: string }>>;
};

type CandidateParameter = {
  readonly name: string;
  readonly in: 'path' | 'query' | 'header';
  readonly required?: boolean;
  readonly schema?: Readonly<Record<string, unknown>>;
};

export type Stage9OperationId = (typeof STAGE9_OPERATION_IDS)[number];
export type Stage9ReadId = (typeof STAGE9_READ_IDS)[number];
export type Stage9MutationId = (typeof STAGE9_MUTATION_IDS)[number];
export type Stage9CommandStatusId = 'getCommandStatusV2';

export const STAGE9_CANDIDATE = {
  candidateVersion: '2.2.0-review',
  bundleSha256: 'a90018a10a447253a5ecbea635df39c05bad9274a56d1659be893a566c4b3f67',
  openapiSha256: '1a5db343470d59df008b079821c74278aa453f242d87bf619d0cecf2c07266b3',
} as const;

export const STAGE9_OPERATION_IDS = [
  'listDocumentsV2', 'listOrderDocumentsV2', 'createOrderDocumentV2', 'getDocumentV2',
  'updateDocumentDraftV2', 'listDocumentVersionsV2', 'createDocumentVersionV2', 'getDocumentVersionV2',
  'listDocumentActivityV2', 'attachDocumentRelationV2', 'detachDocumentRelationV2', 'submitDocumentV2',
  'approveDocumentV2', 'rejectDocumentV2', 'finalizeDocumentV2', 'retryDocumentRenderV2', 'issueDocumentV2',
  'voidDocumentV2', 'listDeliveriesV2', 'getOrderDeliveryV2', 'getDeliveryV2', 'createOrderDeliveryV2',
  'updateDeliveryV2', 'listDeliveryActivityV2', 'reassignDeliveryV2', 'startDeliveryV2',
  'completeDeliveryMilestoneV2', 'skipDeliveryMilestoneV2', 'reportDeliveryExceptionV2',
  'resolveDeliveryExceptionV2', 'correctDeliveryV2', 'reopenDeliveryV2', 'cancelDeliveryV2',
  'attachDeliveryEvidenceV2', 'detachDeliveryEvidenceV2', 'listTasksV2', 'createTaskV2', 'getTaskV2',
  'updateTaskV2', 'listTaskActivityV2', 'listTaskCommentsV2', 'createTaskCommentV2', 'startTaskV2',
  'completeTaskV2', 'cancelTaskV2', 'reopenTaskV2', 'reassignTaskV2', 'addTaskDependencyV2',
  'removeTaskDependencyV2', 'detachTaskCommentAttachmentV2', 'createFileDownloadIntentV2', 'getWorkbenchSummaryV2',
  'getCurrentOrganizationTreeV2', 'listOrganizationUsersV2', 'getGrantableAccessCatalogV2',
] as const satisfies readonly (keyof OperationInputMap)[];

export const STAGE9_READ_IDS = [
  'listDocumentsV2', 'listOrderDocumentsV2', 'getDocumentV2', 'listDocumentVersionsV2',
  'getDocumentVersionV2', 'listDocumentActivityV2', 'listDeliveriesV2', 'getOrderDeliveryV2',
  'getDeliveryV2', 'listDeliveryActivityV2', 'listTasksV2', 'getTaskV2', 'listTaskActivityV2',
  'listTaskCommentsV2', 'getWorkbenchSummaryV2', 'getCurrentOrganizationTreeV2',
  'listOrganizationUsersV2', 'getGrantableAccessCatalogV2',
] as const satisfies readonly Stage9OperationId[];

export const STAGE9_MUTATION_IDS = [
  'createOrderDocumentV2', 'updateDocumentDraftV2', 'createDocumentVersionV2', 'attachDocumentRelationV2',
  'detachDocumentRelationV2', 'submitDocumentV2', 'approveDocumentV2', 'rejectDocumentV2',
  'finalizeDocumentV2', 'retryDocumentRenderV2', 'issueDocumentV2', 'voidDocumentV2', 'createOrderDeliveryV2',
  'updateDeliveryV2', 'reassignDeliveryV2', 'startDeliveryV2', 'completeDeliveryMilestoneV2',
  'skipDeliveryMilestoneV2', 'reportDeliveryExceptionV2', 'resolveDeliveryExceptionV2', 'correctDeliveryV2',
  'reopenDeliveryV2', 'cancelDeliveryV2', 'attachDeliveryEvidenceV2', 'detachDeliveryEvidenceV2',
  'createTaskV2', 'updateTaskV2', 'createTaskCommentV2', 'startTaskV2', 'completeTaskV2', 'cancelTaskV2',
  'reopenTaskV2', 'reassignTaskV2', 'addTaskDependencyV2', 'removeTaskDependencyV2',
  'detachTaskCommentAttachmentV2',
] as const satisfies readonly Stage9OperationId[];

export const DOCUMENT_OPERATION_IDS = [
  'listDocumentsV2', 'listOrderDocumentsV2', 'createOrderDocumentV2', 'getDocumentV2',
  'updateDocumentDraftV2', 'listDocumentVersionsV2', 'createDocumentVersionV2', 'getDocumentVersionV2',
  'listDocumentActivityV2', 'attachDocumentRelationV2', 'detachDocumentRelationV2', 'submitDocumentV2',
  'approveDocumentV2', 'rejectDocumentV2', 'finalizeDocumentV2', 'retryDocumentRenderV2', 'issueDocumentV2',
  'voidDocumentV2',
] as const satisfies readonly Stage9OperationId[];

export const DELIVERY_OPERATION_IDS = [
  'listDeliveriesV2', 'getOrderDeliveryV2', 'getDeliveryV2', 'createOrderDeliveryV2', 'updateDeliveryV2',
  'listDeliveryActivityV2', 'reassignDeliveryV2', 'startDeliveryV2', 'completeDeliveryMilestoneV2',
  'skipDeliveryMilestoneV2', 'reportDeliveryExceptionV2', 'resolveDeliveryExceptionV2', 'correctDeliveryV2',
  'reopenDeliveryV2', 'cancelDeliveryV2', 'attachDeliveryEvidenceV2', 'detachDeliveryEvidenceV2',
] as const satisfies readonly Stage9OperationId[];

export const TASK_OPERATION_IDS = [
  'listTasksV2', 'createTaskV2', 'getTaskV2', 'updateTaskV2', 'listTaskActivityV2', 'listTaskCommentsV2',
  'createTaskCommentV2', 'startTaskV2', 'completeTaskV2', 'cancelTaskV2', 'reopenTaskV2', 'reassignTaskV2',
  'addTaskDependencyV2', 'removeTaskDependencyV2', 'detachTaskCommentAttachmentV2',
] as const satisfies readonly Stage9OperationId[];

export type RequestOf<K extends Stage9OperationId> = Omit<OperationInputMap[K], 'headers'> & {
  readonly idempotencyKey?: string;
  readonly etag?: string;
};

export type ReadInput<K extends Stage9ReadId> = Omit<RequestOf<K>, 'idempotencyKey' | 'etag'>;
export type ResponseOf<K extends Stage9OperationId> = OperationResponseMap[K];
type ResponseData<T> = T extends { readonly data: infer Data } ? Data : never;
type ResourceResponseOf<K extends Stage9OperationId> = K extends Stage9MutationId
  ? Exclude<ResponseOf<K>, { readonly status: 202 }>
  : ResponseOf<K>;
export type ResponseDataOf<K extends Stage9OperationId> = ResponseData<ResourceResponseOf<K>>;
export type ResourceDataOf<K extends Stage9OperationId> = ResponseDataOf<K>;

export interface ResourceResult<T> extends HttpResponse<T> {
  readonly kind: 'resource';
}

export interface PendingResult {
  readonly kind: 'pending';
  readonly commandId: string;
  readonly operationId: Stage9MutationId;
}

export type Stage9MutationResult<T> = ResourceResult<T> | PendingResult | SucceededReceipt;

type Stage9Method<K extends Stage9OperationId> = K extends Stage9ReadId
  ? (input: ReadInput<K>) => Promise<ResponseOf<K>>
  : (input: RequestOf<K>) => Promise<Stage9MutationResult<ResponseDataOf<K>>>;

export type DocumentApi = { [K in (typeof DOCUMENT_OPERATION_IDS)[number]]: Stage9Method<K> };
export type DeliveryApi = { [K in (typeof DELIVERY_OPERATION_IDS)[number]]: Stage9Method<K> };
export type TaskApi = { [K in (typeof TASK_OPERATION_IDS)[number]]: Stage9Method<K> };

export function isStage9OperationId(value: string | undefined): value is Stage9OperationId {
  return value !== undefined && (STAGE9_OPERATION_IDS as readonly string[]).includes(value);
}

export function getStage9Operation(operationId: Stage9OperationId): CandidateOperation {
  const operation = (candidateOperations as unknown as Record<string, CandidateOperation>)[operationId];
  if (operation === undefined) throw new Error(`Unknown Stage 9 candidate operation: ${operationId}`);
  const catalogEntry = candidateCatalog.operations.find((candidate) => candidate.operationId === operationId);
  // Files download intents are part of the signed local 2.2.5 runtime contract,
  // but are deliberately not assigned a Tasks permission in the 2.2.0 catalog.
  if (catalogEntry === undefined && operationId === 'createFileDownloadIntentV2') return operation;
  if (catalogEntry === undefined) throw new Error(`Missing Stage 9 catalog operation: ${operationId}`);
  return { ...operation, permission: catalogEntry.permission };
}

export function getStage9CommandStatusOperation(): CandidateOperation {
  const operation = (candidateOperations as unknown as Record<string, CandidateOperation>).getCommandStatusV2;
  if (operation === undefined) throw new Error('Missing Stage 9 command status operation.');
  return operation;
}

export function createStage9Request<K extends Stage9OperationId>(operationId: K, input: RequestOf<K>): ApiRequest {
  const operation = getStage9Operation(operationId);
  const pathParams = ('pathParams' in input ? input.pathParams : undefined) as Record<string, string> | undefined;
  const path = operation.path.replace(/\{([^}]+)\}/g, (_match, name: string) => {
    const value = pathParams?.[name];
    if (typeof value !== 'string' || value.length === 0) throw new Error(`Missing Stage 9 path parameter: ${name}`);
    return encodeURIComponent(value);
  });
  const query = encodeStage9Query(operationId as Stage9ReadId, input as ReadInput<Stage9ReadId>);
  const queryString = query.toString();
  const body = 'body' in input ? input.body : undefined;
  const requiresCsrf = operation.parameters?.some((parameter) => parameter.in === 'header' && parameter.name.toLowerCase() === 'x-csrf-token' && parameter.required === true) ?? false;
  const request: ApiRequest = {
    apiVersion: 'v2',
    method: operation.method.toUpperCase(),
    href: `/api/v2${path}${queryString.length > 0 ? `?${queryString}` : ''}`,
    operationId,
    requiresCsrf,
    ...(body === undefined ? {} : { body }),
    ...('idempotencyKey' in input && input.idempotencyKey !== undefined ? { idempotencyKey: input.idempotencyKey } : {}),
    ...('etag' in input && input.etag !== undefined ? { etag: input.etag } : {}),
  };
  return request;
}

export function encodeStage9Query<K extends Stage9ReadId>(operationId: K, input: ReadInput<K>): URLSearchParams {
  const operation = getStage9Operation(operationId);
  const query = ('query' in input ? input.query : undefined) as Record<string, unknown> | undefined;
  const queryParameters = (operation.parameters ?? []).filter((parameter) => parameter.in === 'query');
  const parametersByName = new Map(queryParameters.map((parameter) => [parameter.name, parameter]));
  for (const name of Object.keys(query ?? {})) {
    if (!parametersByName.has(name)) throw new Error(`Unknown Stage 9 query parameter: ${name}`);
  }
  const encoded = new URLSearchParams();
  for (const parameter of queryParameters) {
    const value = query?.[parameter.name] ?? (parameter.name === 'page[size]' ? 20 : undefined);
    if (value === undefined) continue;
    const schema = resolveSchema(parameter.schema);
    if (Array.isArray(value)) {
      if (schema.type !== 'array') throw new Error(`Repeated scalar query parameter: ${parameter.name}`);
      if (new Set(value.map(String)).size !== value.length) throw new Error(`Duplicate array query parameter: ${parameter.name}`);
      for (const item of value) {
        validateQueryValue(item, resolveSchema(schema.items as Readonly<Record<string, unknown>> | undefined), parameter.name);
        encoded.append(parameter.name, String(item));
      }
      continue;
    }
    if (schema.type === 'array') throw new Error(`Array query parameter must be repeated: ${parameter.name}`);
    validateQueryValue(value, schema, parameter.name);
    encoded.append(parameter.name, String(value));
  }
  return encoded;
}

function validateQueryValue(value: unknown, schema: Readonly<Record<string, unknown>> | undefined, name: string): void {
  if (value === null || (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean')) {
    throw new Error(`Invalid query parameter: ${name}`);
  }
  if (schema?.type === 'integer' && (!Number.isInteger(value) || (typeof value === 'number' && (value < 1 || value > 100)))) {
    throw new Error(`Invalid query parameter: ${name}`);
  }
  if (Array.isArray(schema?.enum) && !schema.enum.includes(value)) throw new Error(`Invalid query parameter: ${name}`);
}

function resolveSchema(schema: Readonly<Record<string, unknown>> | undefined): Readonly<Record<string, unknown>> {
  const reference = schema?.$ref;
  if (typeof reference !== 'string' || !reference.startsWith('#/components/schemas/')) return schema ?? {};
  const name = reference.slice('#/components/schemas/'.length);
  const resolved = (candidateDocument.components as { schemas?: Record<string, Readonly<Record<string, unknown>>> } | undefined)?.schemas?.[name];
  return resolved ?? {};
}
