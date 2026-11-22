import {
  runRecoveryFixture,
  type RecoveryFixtureEvidence,
} from './recovery-fixtures';

describe('browser recovery fixtures', () => {
  it.each([502, 503] as const)('proves same-key recovery after %s result unknown', async (status) => {
    const evidence = await runRecoveryFixture(status);

    expect(evidence.scenario).toBe(`http-${status}`);
    expect(evidence.state).toBe('recovered');
    expect(evidence.initial?.responseStatus).toBe(status);
    expect(evidence.status?.responseState).toBe('RECOVERY_REQUIRED');
    expect(evidence.replay?.responseStatus).toBe(201);
    expect(evidence.sameIdempotencyKey).toBe(true);
    expect(evidence.sameCanonicalBody).toBe(true);
    expect(evidence.sameEtag).toBe(true);
    if (status === 503) expect(evidence.initial?.etag).toBeUndefined();
    expect(evidence.sameOperationId).toBe(true);
    expect(evidence.sameApiVersion).toBe(true);
  });

  it.each([
    ['reservation-issue', 'ISSUE', 'issueInventoryReservationV2'],
    ['reservation-release', 'RELEASE', 'releaseInventoryReservationV2'],
  ] as const)('proves generated v2 terminal recovery for %s', async (scenario, action, commandOperationId) => {
    const evidence = await runRecoveryFixture(scenario);
    const reservationId = '00000000-0000-4000-8000-000000000801';
    const operationId = action === 'ISSUE'
      ? '00000000-0000-4000-8000-000000000921'
      : '00000000-0000-4000-8000-000000000922';
    const reservationGet = evidence.authoritative?.find((record) => record.operationId === 'getInventoryReservationV2');
    const operationGet = evidence.authoritative?.find((record) => record.operationId === 'getInventoryOperationV2');

    expect(evidence.scenario).toBe(scenario);
    expect(evidence.state).toBe('recovered');
    expect(evidence.initial?.operationId).toBe(commandOperationId);
    expect(evidence.initial?.responseStatus).toBe(202);
    expect(evidence.status?.operationId).toBe('getCommandStatusV2');
    expect(evidence.status?.responseState).toBe('SUCCEEDED');
    expect(evidence.status?.headers['x-command-operation']).toBe(commandOperationId);
    expect(evidence.terminalResult).toEqual({ reservationId, operationId });
    expect(reservationGet?.href).toBe(`/api/v2/inventory/reservations/${reservationId}`);
    expect(operationGet?.href).toBe(`/api/v2/inventory/operations/${operationId}`);
    expect(reservationGet?.headers['x-csrf-token']).toBeUndefined();
    expect(operationGet?.headers['x-csrf-token']).toBeUndefined();
    expect(evidence.sameOperationId).toBe(true);
    expect(evidence.sameApiVersion).toBe(true);
  });

  it('proves session A pending query and command cannot cross into session B', async () => {
    const evidence: RecoveryFixtureEvidence = await runRecoveryFixture('session-epoch');

    expect(evidence.scenario).toBe('session-epoch');
    expect(evidence.state).toBe('isolated');
    expect(evidence.sessionA?.pendingBeforeSwitch).toBe(1);
    expect(evidence.sessionA?.queryRejected).toBe(true);
    expect(evidence.sessionA?.commandRejected).toBe(true);
    expect(evidence.sessionA?.queryCacheAfterSwitch).toBe(false);
    expect(evidence.sessionA?.pendingAfterSwitch).toBe(0);
    expect(evidence.sessionB?.userId).toBe('fixture-session-b');
    expect(evidence.sessionB?.epoch).toBeGreaterThan(evidence.sessionA?.epoch ?? 0);
  });
});
