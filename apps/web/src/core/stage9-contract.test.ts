import candidateCatalog from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/joyho-40-operations.json';

import {
  STAGE9_CANDIDATE,
  STAGE9_MUTATION_IDS,
  STAGE9_OPERATION_IDS,
  STAGE9_READ_IDS,
  createStage9Request,
  getStage9Operation,
  type ResourceDataOf,
} from './stage9-contract';

type MustBeNever<T extends never> = T;
type CreateTaskPendingDataMustNotBeResource = MustBeNever<
  Extract<ResourceDataOf<'createTaskV2'>, { operationId: string }>
>;

void (undefined as unknown as CreateTaskPendingDataMustNotBeResource);

const EXPECTED_OPERATION_IDS = [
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
] as const;

describe('Stage 9 candidate contract', () => {
  it('pins the accepted candidate identity and operation split', () => {
    expect(STAGE9_CANDIDATE).toEqual({
      candidateVersion: '2.2.0-review',
      bundleSha256: 'a90018a10a447253a5ecbea635df39c05bad9274a56d1659be893a566c4b3f67',
      openapiSha256: '1a5db343470d59df008b079821c74278aa453f242d87bf619d0cecf2c07266b3',
    });
    expect(STAGE9_OPERATION_IDS).toEqual(EXPECTED_OPERATION_IDS);
    expect(STAGE9_OPERATION_IDS.filter((operationId) => operationId !== 'createFileDownloadIntentV2'))
      .toEqual(candidateCatalog.operations.map((operation) => operation.operationId));
    expect(getStage9Operation('createFileDownloadIntentV2')).toMatchObject({
      method: 'POST', path: '/files/{fileId}/download-intents',
      parameters: [
        { name: 'fileId', in: 'path', required: true },
        { name: 'X-CSRF-Token', in: 'header', required: true },
        { name: 'X-Request-ID', in: 'header', required: false },
      ],
    });
    expect(STAGE9_READ_IDS).toHaveLength(18);
    expect(STAGE9_MUTATION_IDS).toHaveLength(36);
    expect(new Set([...STAGE9_READ_IDS, ...STAGE9_MUTATION_IDS]).size).toBe(54);
  });

  it('encodes repeated array filters and rejects duplicate scalar or unknown sort values', () => {
    const request = createStage9Request('listTasksV2', {
      query: {
        'filter[status]': ['TODO', 'IN_PROGRESS'],
        'filter[dueBucket]': ['TODAY'],
        sort: 'dueAt,id',
        'page[size]': 20,
      },
    });

    expect(request.href).toBe('/api/v2/tasks?page%5Bsize%5D=20&filter%5Bstatus%5D=TODO&filter%5Bstatus%5D=IN_PROGRESS&filter%5BdueBucket%5D=TODAY&sort=dueAt%2Cid');
    expect(request.requiresCsrf).toBe(false);
    expect(() => createStage9Request('listTasksV2', { query: { 'page[size]': [20, 21] } as never })).toThrow(/duplicate|repeated|scalar/i);
    expect(() => createStage9Request('listTasksV2', { query: { sort: 'updatedAt' } as never })).toThrow(/sort|invalid/i);
    expect(() => createStage9Request('listTasksV2', { query: { unknown: 'value' } as never })).toThrow(/unknown/i);
  });

  it('keeps fine-grained permission names and excludes the forbidden coarse aliases', () => {
    const finePermissions = new Set([
      'delivery.progress', 'delivery.evidence', 'task.start', 'task.dependency',
      'organization.tree.read', 'user.list', 'access.grantable.read',
    ]);
    const coarseAliases = new Set(['delivery.update', 'task.update', 'identity.user.read', 'identity.role.read']);
    const fineOperations = STAGE9_OPERATION_IDS.filter((operationId) => operationId !== 'createFileDownloadIntentV2'
      && finePermissions.has(getStage9Operation(operationId).permission ?? ''));

    expect(fineOperations.length).toBeGreaterThan(0);
    expect(fineOperations.every((operationId) => !coarseAliases.has(getStage9Operation(operationId).permission ?? ''))).toBe(true);
    expect(getStage9Operation('createTaskV2').permission).toBe('task.create');
    expect(getStage9Operation('createTaskV2').requestSchema).not.toContain('dependencyIds');
  });
});
