import { describe, expect, it } from 'vitest';
import type { DeliveryDetailApi } from '../../../apps/api/src/modules/operations/delivery/application/delivery-read.ports.js';
import { projectDeliveryReplayReceipt } from '../../../apps/api/src/modules/operations/delivery/transport/delivery-replay-projection.js';

describe('Delivery replay receipt projection', () => {
  it('removes historical transitions when the current delivery is blocked or its pending milestone moved', () => {
    const shippedTransition: DeliveryDetailApi['allowedTransitions'][number] = {
      action: 'COMPLETE_MILESTONE', operationId: 'completeDeliveryMilestoneV2',
      targetStatus: 'IN_PROGRESS', targetMilestone: 'SHIPPED',
      requirements: { reason: false, note: false, evidence: false },
    };
    const stored = {
      version: 4,
      status: 'IN_PROGRESS',
      currentMilestone: 'FOB_COMPLETED',
      capabilities: ['delivery.completeMilestone'],
      allowedTransitions: [shippedTransition],
      milestones: [], evidence: [],
      order: { visibility: 'REDACTED', type: 'ORDER', id: null, label: null, href: null },
      owner: null, ownerGroup: { visibility: 'REDACTED', id: null, label: null },
      audit: { createdBy: { visibility: 'REDACTED', id: null, label: null }, updatedBy: { visibility: 'REDACTED', id: null, label: null } },
    } as unknown as DeliveryDetailApi;

    const blocked = projectDeliveryReplayReceipt(stored, {
      ...stored, status: 'BLOCKED', capabilities: [], allowedTransitions: [], version: 5,
    }, new Set());
    expect(blocked.capabilities).toEqual([]);
    expect(blocked.allowedTransitions).toEqual([]);
    expect(blocked.version).toBe(4);
    expect(blocked.status).toBe('IN_PROGRESS');

    const movedPendingTarget = projectDeliveryReplayReceipt(stored, {
      ...stored,
      status: 'IN_PROGRESS', version: 5,
      capabilities: ['delivery.completeMilestone'],
      allowedTransitions: [{ ...shippedTransition, targetMilestone: 'ARRIVED_PORT' }],
    }, new Set());
    expect(movedPendingTarget.capabilities).toEqual(['delivery.completeMilestone']);
    expect(movedPendingTarget.allowedTransitions).toEqual([]);
    expect(movedPendingTarget.version).toBe(4);
  });

  it('keeps the stored business receipt while intersecting current order, identity, and file visibility', () => {
    const stored = {
      version: 2,
      milestones: [{ code: 'SHIPPED', status: 'PENDING', plannedAt: '2027-01-03T04:05:06.123Z', actualAt: null, location: 'Harbor A', note: 'Gate 1' }],
      order: { visibility: 'VISIBLE', type: 'ORDER', id: 'order-1', label: 'Order 1', href: '/api/v2/orders/order-1' },
      owner: { visibility: 'VISIBLE', id: 'owner-1', label: 'Owner 1' },
      ownerGroup: { visibility: 'VISIBLE', id: 'group-1', label: 'Group 1' },
      audit: {
        createdBy: { visibility: 'VISIBLE', id: 'creator-1', label: 'Creator 1' },
        updatedBy: { visibility: 'VISIBLE', id: 'editor-1', label: 'Editor 1' },
      },
      capabilities: ['delivery.reportException', 'delivery.resolveException'],
      allowedTransitions: [],
      evidence: [{ id: 'file-1', name: 'first.pdf' }, { id: 'file-2', name: 'second.pdf' }],
    } as unknown as DeliveryDetailApi;
    const current = {
      version: 4,
      milestones: [{ code: 'SHIPPED', status: 'PENDING', plannedAt: null, actualAt: null, location: null, note: null }],
      order: { visibility: 'REDACTED', type: 'ORDER', id: null, label: null, href: null },
      owner: { visibility: 'REDACTED', id: null, label: null },
      ownerGroup: { visibility: 'VISIBLE', id: 'group-1', label: 'Group 1' },
      audit: {
        createdBy: { visibility: 'REDACTED', id: null, label: null },
        updatedBy: { visibility: 'VISIBLE', id: 'editor-1', label: 'Editor 1' },
      },
      capabilities: ['delivery.reportException'],
      allowedTransitions: [],
      evidence: [{ id: 'file-2', name: 'second.pdf-current' }],
    } as unknown as DeliveryDetailApi;

    const replay = projectDeliveryReplayReceipt(stored, current, new Set(['editor-1']));

    expect(replay.version).toBe(2);
    expect(replay.milestones).toEqual(stored.milestones);
    expect(replay.order).toMatchObject({ visibility: 'REDACTED', id: null, href: null });
    expect(replay.owner).toMatchObject({ visibility: 'REDACTED', id: null });
    expect(replay.ownerGroup).toEqual(stored.ownerGroup);
    expect(replay.audit.createdBy).toMatchObject({ visibility: 'REDACTED', id: null });
    expect(replay.audit.updatedBy).toEqual(stored.audit.updatedBy);
    expect(replay.evidence).toEqual([stored.evidence[1]]);
    expect(replay.capabilities).toEqual(['delivery.reportException']);
  });

  it('projects historical identity references by their own current visibility, not the current audit slots', () => {
    const stored = {
      version: 2,
      order: { visibility: 'VISIBLE', type: 'ORDER', id: 'order-1', label: 'Order 1', href: '/api/v2/orders/order-1' },
      owner: { visibility: 'VISIBLE', id: 'owner-1', label: 'Owner 1' },
      ownerGroup: { visibility: 'VISIBLE', id: 'group-1', label: 'Group 1' },
      audit: {
        createdBy: { visibility: 'VISIBLE', id: 'creator-1', label: 'Creator 1' },
        updatedBy: { visibility: 'VISIBLE', id: 'original-editor', label: 'Original editor' },
      },
      capabilities: ['delivery.reportException', 'delivery.resolveException'],
      allowedTransitions: [],
      evidence: [],
    } as unknown as DeliveryDetailApi;
    const current = {
      ...stored,
      version: 4,
      owner: { visibility: 'REDACTED', id: null, label: null },
      audit: {
        createdBy: { visibility: 'REDACTED', id: null, label: null },
        updatedBy: { visibility: 'VISIBLE', id: 'later-editor', label: 'Later editor' },
      },
      capabilities: ['delivery.reportException'],
    } as unknown as DeliveryDetailApi;

    const stillVisible = projectDeliveryReplayReceipt(stored, current, new Set(['original-editor']));
    expect(stillVisible.audit.updatedBy).toEqual(stored.audit.updatedBy);
    expect(stillVisible.capabilities).toEqual(['delivery.reportException']);

    const revoked = projectDeliveryReplayReceipt(stored, current, new Set());
    expect(revoked.audit.updatedBy).toMatchObject({ visibility: 'REDACTED', id: null, label: null });
    expect(revoked.audit.createdBy).toMatchObject({ visibility: 'REDACTED', id: null, label: null });
  });
});
