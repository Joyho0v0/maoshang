import { describe, expect, it } from 'vitest';
import { V2Controller } from '../../apps/api/src/modules/v2/v2.controller.js';

describe('Gate 4 v2 inventory and receivables route surface', () => {
  it('registers every frozen inventory and payment operation on the owning controller', () => {
    const methods = [
      'listInventoryBalances', 'listInventoryMovements', 'listInventoryReservations', 'getInventoryReservation',
      'releaseInventoryReservation', 'issueInventoryReservation', 'listSimpleInventoryObservations',
      'createSimpleInventoryObservation', 'getSimpleInventoryObservation', 'getInventoryOperation',
      'createInitialReceipt', 'createInventoryReceipt', 'createInventoryAdjustment', 'reverseInventoryOperation',
      'listPayments', 'createPayment', 'getPayment', 'attachPaymentProof', 'submitPaymentReview',
      'reviewPayment', 'reversePayment',
    ] as const;
    for (const method of methods) expect(typeof V2Controller.prototype[method]).toBe('function');
  });
});
