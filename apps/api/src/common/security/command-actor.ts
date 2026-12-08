export const INVENTORY_LIFECYCLE_SERVICE_CODE = 'INVENTORY_LIFECYCLE_WORKER' as const;

export type UserCommandActor = {
  kind: 'USER';
  userId: string;
};

export type ServiceCommandActor = {
  kind: 'SERVICE';
  servicePrincipalId: string;
  serviceCode: typeof INVENTORY_LIFECYCLE_SERVICE_CODE;
};

export type CommandActor = UserCommandActor | ServiceCommandActor;

export type PersistedCommandActor = {
  actorKind: CommandActor['kind'];
  actorUserId: string | null;
  actorServicePrincipalId: string | null;
  outboxActor: Record<string, string>;
};

export function userCommandActor(userId: string): UserCommandActor {
  return { kind: 'USER', userId };
}

export function serviceCommandActor(servicePrincipalId: string): ServiceCommandActor {
  return { kind: 'SERVICE', servicePrincipalId, serviceCode: INVENTORY_LIFECYCLE_SERVICE_CODE };
}

/**
 * Enforce the actor boundary at the owning command, not at a caller convention.
 * Service actors are deliberately limited to the expiry command; all other
 * inventory mutations must retain a human authenticated actor.
 */
export function assertInventoryCommandActor(actor: CommandActor, operationType: 'RELEASE' | 'EXPIRY_RELEASE' | 'ISSUE' | string): void {
  if (operationType === 'EXPIRY_RELEASE' && actor.kind !== 'SERVICE') {
    throw new Error('SERVICE actor is required for EXPIRY_RELEASE.');
  }
  if (actor.kind === 'SERVICE' && actor.serviceCode !== INVENTORY_LIFECYCLE_SERVICE_CODE) {
    throw new Error('Unsupported inventory service actor.');
  }
  if (operationType !== 'EXPIRY_RELEASE' && actor.kind !== 'USER') {
    throw new Error('SERVICE actor is not allowed for user inventory commands.');
  }
}

export function actorPersistence(actor: CommandActor): PersistedCommandActor {
  if (actor.kind === 'USER') {
    return {
      actorKind: 'USER',
      actorUserId: actor.userId,
      actorServicePrincipalId: null,
      outboxActor: { kind: 'USER', userId: actor.userId },
    };
  }
  return {
    actorKind: 'SERVICE',
    actorUserId: null,
    actorServicePrincipalId: actor.servicePrincipalId,
    outboxActor: { kind: 'SERVICE', servicePrincipalId: actor.servicePrincipalId, serviceCode: actor.serviceCode },
  };
}
