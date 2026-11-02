import { describe, expect, it } from 'vitest';
import {
  INVENTORY_LIFECYCLE_SERVICE_CODE,
  assertInventoryCommandActor,
  actorPersistence,
  serviceCommandActor,
  userCommandActor,
} from '../../apps/api/src/common/security/command-actor.js';

describe('inventory command actor boundary', () => {
  it('maps a user actor to user persistence and outbox references', () => {
    const actor = userCommandActor('00000000-0000-4000-8000-000000000901');

    expect(actorPersistence(actor)).toEqual({
      actorKind: 'USER',
      actorUserId: actor.userId,
      actorServicePrincipalId: null,
      outboxActor: { kind: 'USER', userId: actor.userId },
    });
  });

  it('maps only the inventory lifecycle service actor to service persistence', () => {
    const actor = serviceCommandActor('00000000-0000-4000-8000-000000000902');

    expect(actor.serviceCode).toBe(INVENTORY_LIFECYCLE_SERVICE_CODE);
    expect(actorPersistence(actor)).toEqual({
      actorKind: 'SERVICE',
      actorUserId: null,
      actorServicePrincipalId: actor.servicePrincipalId,
      outboxActor: {
        kind: 'SERVICE',
        servicePrincipalId: actor.servicePrincipalId,
        serviceCode: INVENTORY_LIFECYCLE_SERVICE_CODE,
      },
    });
  });

  it('rejects human actors for expiry and service actors for user commands', () => {
    expect(() => assertInventoryCommandActor(userCommandActor('00000000-0000-4000-8000-000000000903'), 'EXPIRY_RELEASE')).toThrow('SERVICE actor is required');
    expect(() => assertInventoryCommandActor(serviceCommandActor('00000000-0000-4000-8000-000000000904'), 'RELEASE')).toThrow('SERVICE actor is not allowed');
  });

  it('does not allow a caller to forge an unsupported service code', () => {
    expect(() => assertInventoryCommandActor({ kind: 'SERVICE', servicePrincipalId: '00000000-0000-4000-8000-000000000905', serviceCode: 'OTHER' as never }, 'EXPIRY_RELEASE')).toThrow('Unsupported inventory service actor');
  });
});
