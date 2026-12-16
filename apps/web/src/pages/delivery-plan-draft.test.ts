import { deliveryDetailFixture } from '../core/delivery-read-fixtures';
import type { DeliveryV2 } from '../core/delivery-read-api';
import {
  deliveryPlanDraftFromDelivery,
  deliveryPlanDraftProblem,
  deliveryPlanPatchFor,
  firstPendingPlanMilestone,
  isDeliveryPlanEditable,
  type DeliveryPlanDraft,
} from './delivery-plan-draft';

const editableDelivery: DeliveryV2 = { ...deliveryDetailFixture, capabilities: ['delivery.update'] };

describe('Delivery plan draft', () => {
  it('uses the first pending milestone as the edit target', () => {
    expect(firstPendingPlanMilestone(deliveryDetailFixture)?.code).toBe('ARRIVED_PORT');
    const expectedLocalTime = new Date(Date.parse('2026-12-20T08:00:00Z')
      - new Date('2026-12-20T08:00:00Z').getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    expect(deliveryPlanDraftFromDelivery(deliveryDetailFixture)).toEqual({
      plannedAt: expectedLocalTime, location: '鹿特丹', note: '',
    });
  });

  it('sends only changed fields and uses null to clear optional values', () => {
    const baseline = deliveryPlanDraftFromDelivery(editableDelivery);
    const changed: DeliveryPlanDraft = { ...baseline, location: '', note: '预约码头' };
    expect(deliveryPlanPatchFor(editableDelivery, new Set(['location', 'note']), changed)).toEqual({
      location: null,
      note: '预约码头',
    });
    expect(deliveryPlanPatchFor(editableDelivery, new Set(), baseline)).toBeUndefined();
  });

  it('converts local datetime to UTC and rejects invalid or overlong plan values', () => {
    const baseline = deliveryPlanDraftFromDelivery(editableDelivery);
    const changed: DeliveryPlanDraft = { ...baseline, plannedAt: '2026-12-21T08:30', location: 'x'.repeat(257) };
    expect(deliveryPlanPatchFor(editableDelivery, new Set(['plannedAt']), changed)?.plannedAt)
      .toBe(new Date('2026-12-21T08:30').toISOString());
    expect(deliveryPlanPatchFor(editableDelivery, new Set(['plannedAt']), { ...changed, plannedAt: '2026-02-30T08:30' }))
      .toBeUndefined();
    expect(deliveryPlanPatchFor(editableDelivery, new Set(['location']), changed)).toBeUndefined();
    expect(deliveryPlanPatchFor(editableDelivery, new Set(['note']), { ...baseline, note: 'n'.repeat(2049) })).toBeUndefined();
  });

  it('counts location and note limits in Unicode code points and explains invalid edits', () => {
    const baseline = deliveryPlanDraftFromDelivery(editableDelivery);
    const emojiLocation = '🚢'.repeat(256);
    expect(deliveryPlanPatchFor(editableDelivery, new Set(['location']), { ...baseline, location: emojiLocation }))
      .toEqual({ location: emojiLocation });
    expect(deliveryPlanDraftProblem(editableDelivery, new Set(['location']), { ...baseline, location: '🚢'.repeat(257) }))
      .toBe('地点最多 256 个 Unicode 字符。');
    expect(deliveryPlanDraftProblem(editableDelivery, new Set(['note']), { ...baseline, note: 'n'.repeat(2049) }))
      .toBe('说明最多 2048 个 Unicode 字符。');
    expect(deliveryPlanDraftProblem(editableDelivery, new Set(['plannedAt']), { ...baseline, plannedAt: '2026-02-30T08:30' }))
      .toBe('请输入有效的计划时间。');
  });

  it('enables editing only with the resource capability, mutable status, and a pending milestone', () => {
    expect(isDeliveryPlanEditable({ ...deliveryDetailFixture, capabilities: ['delivery.update'] })).toBe(true);
    expect(isDeliveryPlanEditable(deliveryDetailFixture)).toBe(false);
    expect(isDeliveryPlanEditable({ ...deliveryDetailFixture, capabilities: ['delivery.update'], status: 'COMPLETED' })).toBe(false);
    expect(isDeliveryPlanEditable({
      ...deliveryDetailFixture,
      capabilities: ['delivery.update'],
      milestones: deliveryDetailFixture.milestones.map((milestone) => ({ ...milestone, status: 'COMPLETED' as const })),
    })).toBe(false);
  });
});
