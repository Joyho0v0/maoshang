import { describe, expect, it } from 'vitest';
import {
  normalizeInventoryQuantity,
  sortInventoryLockKeys,
  validateInventoryLines,
  validateInventoryLinesWithOptions,
  type InventoryLine,
} from '../../apps/api/src/modules/inventory/domain/inventory.js';
import {
  assertPaymentReviewTransition,
  assertPaymentDutiesSeparated,
  type PaymentStatus,
} from '../../apps/api/src/modules/receivables/domain/receivables.js';
import { normalizePaymentAmount } from '../../apps/api/src/modules/receivables/infrastructure/postgres-receivables.store.js';

describe('inventory domain invariants', () => {
  it('normalizes DecimalString without using floating point and rejects excess precision', () => {
    expect(normalizeInventoryQuantity('1.2')).toBe('1.200000');
    expect(normalizeInventoryQuantity('0.000001')).toBe('0.000001');
    expect(() => normalizeInventoryQuantity('1.0000001')).toThrow('DECIMAL_SCALE');
    expect(() => normalizeInventoryQuantity(1.2 as unknown as string)).toThrow('DECIMAL_STRING');
    expect(() => normalizeInventoryQuantity('0')).toThrow('POSITIVE_QUANTITY');
  });

  it('sorts inventory locks by location then SKU and rejects duplicate lines', () => {
    const lines: InventoryLine[] = [
      { skuId: '00000000-0000-4000-8000-000000000002', locationId: '00000000-0000-4000-8000-000000000002', quantity: '2', unit: 'PCS' },
      { skuId: '00000000-0000-4000-8000-000000000001', locationId: '00000000-0000-4000-8000-000000000002', quantity: '1', unit: 'PCS' },
      { skuId: '00000000-0000-4000-8000-000000000003', locationId: '00000000-0000-4000-8000-000000000001', quantity: '1', unit: 'PCS' },
    ];
    expect(sortInventoryLockKeys(lines)).toEqual([
      '00000000-0000-4000-8000-000000000001:00000000-0000-4000-8000-000000000003',
      '00000000-0000-4000-8000-000000000002:00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002:00000000-0000-4000-8000-000000000002',
    ]);
    expect(() => validateInventoryLines([...lines, lines[0]!])).toThrow('DUPLICATE_SKU_LOCATION');
  });

  it('allows signed quantities only for adjustments and keeps negative zero invalid', () => {
    const line: InventoryLine = { skuId: '00000000-0000-4000-8000-000000000001', locationId: '00000000-0000-4000-8000-000000000002', quantity: '-1.25', unit: 'PCS' };
    expect(validateInventoryLinesWithOptions([line], { allowSignedQuantity: true })[0]?.quantity).toBe('-1.250000');
    expect(() => validateInventoryLines([line])).toThrow('DECIMAL_STRING');
    expect(() => validateInventoryLinesWithOptions([{ ...line, quantity: '-0' }], { allowSignedQuantity: true })).toThrow('POSITIVE_QUANTITY');
  });
});

describe('receivables domain invariants', () => {
  it('requires submitter and reviewer to be different users', () => {
    expect(() => assertPaymentDutiesSeparated('user-a', 'user-a')).toThrow('DUTY_SEPARATION');
    expect(() => assertPaymentDutiesSeparated('user-a', 'user-b')).not.toThrow();
  });

  it.each([
    ['PENDING', 'SUBMIT_REVIEW', 'PENDING_REVIEW'],
    ['PENDING_REVIEW', 'APPROVE', 'APPROVED'],
    ['PENDING_REVIEW', 'REJECT', 'REJECTED'],
    ['APPROVED', 'REVERSE', 'REVERSED'],
  ] as const)('allows %s -> %s -> %s', (current, action, expected) => {
    expect(assertPaymentReviewTransition(current as PaymentStatus, action)).toBe(expected);
  });

  it('rejects a review action from an incompatible state', () => {
    expect(() => assertPaymentReviewTransition('REVERSED', 'APPROVE')).toThrow('PAYMENT_STATE');
  });

  it('normalizes positive payment amounts without floating point coercion', () => {
    expect(normalizePaymentAmount('20.00')).toBe('20.0000');
    expect(normalizePaymentAmount('0.10')).toBe('0.1000');
    expect(() => normalizePaymentAmount('0.0000')).toThrowError(expect.objectContaining({ code: 'VALIDATION_FAILED', meta: expect.objectContaining({ violations: [expect.objectContaining({ code: 'DECIMAL_SCALE' })] }) }));
    expect(() => normalizePaymentAmount('1.00001')).toThrowError(expect.objectContaining({ code: 'VALIDATION_FAILED', meta: expect.objectContaining({ violations: [expect.objectContaining({ code: 'DECIMAL_SCALE' })] }) }));
    expect(() => normalizePaymentAmount('01.00')).toThrowError(expect.objectContaining({ code: 'VALIDATION_FAILED', meta: expect.objectContaining({ violations: [expect.objectContaining({ code: 'DECIMAL_STRING' })] }) }));
  });
});
