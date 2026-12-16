import type { DeliveryV2 } from '../core/delivery-read-api';
import type { DeliveryUpdateRequest } from '../core/delivery-plan-api';

export interface DeliveryPlanDraft {
  readonly plannedAt: string;
  readonly location: string;
  readonly note: string;
}

export type DeliveryPlanField = keyof DeliveryUpdateRequest;

export function firstPendingPlanMilestone(delivery: DeliveryV2): DeliveryV2['milestones'][number] | undefined {
  return delivery.milestones.find(({ status }) => status === 'PENDING');
}

export function isDeliveryPlanEditable(delivery: DeliveryV2): boolean {
  return delivery.capabilities.includes('delivery.update')
    && ['PLANNED', 'IN_PROGRESS', 'BLOCKED'].includes(delivery.status)
    && firstPendingPlanMilestone(delivery) !== undefined;
}

export function deliveryPlanDraftFromDelivery(delivery: DeliveryV2): DeliveryPlanDraft {
  const milestone = firstPendingPlanMilestone(delivery);
  if (milestone === undefined) return { plannedAt: '', location: '', note: '' };
  return {
    plannedAt: toLocalDateTimeInput(milestone.plannedAt),
    location: milestone.location ?? '',
    note: milestone.note ?? '',
  };
}

export function deliveryPlanPatchFor(
  delivery: DeliveryV2,
  edited: ReadonlySet<DeliveryPlanField>,
  draft: DeliveryPlanDraft,
): DeliveryUpdateRequest | undefined {
  const milestone = firstPendingPlanMilestone(delivery);
  if (milestone === undefined || !isDeliveryPlanEditable(delivery)) return undefined;
  const patch: Partial<DeliveryUpdateRequest> = {};
  if (edited.has('plannedAt')) {
    const plannedAt = draft.plannedAt.length === 0 ? null : parseLocalDateTime(draft.plannedAt);
    if (plannedAt === undefined) return undefined;
    if (!sameOptionalInstant(plannedAt, milestone.plannedAt)) patch.plannedAt = plannedAt;
  }
  if (edited.has('location')) {
    if ([...draft.location].length > 256) return undefined;
    const location = draft.location.length === 0 ? null : draft.location;
    if (location !== (milestone.location ?? null)) patch.location = location;
  }
  if (edited.has('note')) {
    if ([...draft.note].length > 2048) return undefined;
    const note = draft.note.length === 0 ? null : draft.note;
    if (note !== (milestone.note ?? null)) patch.note = note;
  }
  return Object.keys(patch).length === 0 ? undefined : patch as DeliveryUpdateRequest;
}

export function deliveryPlanDraftProblem(
  delivery: DeliveryV2,
  edited: ReadonlySet<DeliveryPlanField>,
  draft: DeliveryPlanDraft,
): string | undefined {
  if (edited.size === 0) return undefined;
  if ([...draft.location].length > 256) return '地点最多 256 个 Unicode 字符。';
  if ([...draft.note].length > 2048) return '说明最多 2048 个 Unicode 字符。';
  if (edited.has('plannedAt') && draft.plannedAt !== '' && parseLocalDateTime(draft.plannedAt) === undefined) {
    return '请输入有效的计划时间。';
  }
  if (deliveryPlanPatchFor(delivery, edited, draft) === undefined) return '计划字段没有有效变化。';
  return undefined;
}

export function deliveryPlanFieldChanged(
  field: DeliveryPlanField,
  value: string,
  baseline: DeliveryPlanDraft,
): boolean {
  if (field === 'plannedAt') return value !== baseline.plannedAt;
  return value !== baseline[field];
}

function toLocalDateTimeInput(value: string | null): string {
  if (value === null) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function parseLocalDateTime(value: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return undefined;
  const [datePart, timePart] = value.split('T');
  if (datePart === undefined || timePart === undefined) return undefined;
  const [year, month, day] = datePart.split('-').map(Number);
  const [hour, minute] = timePart.split(':').map(Number);
  const local = new Date(year ?? 0, (month ?? 1) - 1, day ?? 1, hour ?? 0, minute ?? 0);
  if (local.getFullYear() !== year || local.getMonth() !== (month ?? 1) - 1
    || local.getDate() !== day || local.getHours() !== hour || local.getMinutes() !== minute) return undefined;
  return local.toISOString();
}

function sameOptionalInstant(left: string | null, right: string | null): boolean {
  if (left === null || right === null) return left === right;
  return Date.parse(left) === Date.parse(right);
}
