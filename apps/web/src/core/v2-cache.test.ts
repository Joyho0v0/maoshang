import {
  paymentMutationInvalidations,
  reservationMutationInvalidations,
  operationMutationInvalidations,
} from './v2-cache';

describe('v2 cache invalidation plans', () => {
  it('invalidates reservation command details and every affected cross-domain list', () => {
    expect(reservationMutationInvalidations({
      reservationId: 'reservation-1',
      operationId: 'operation-1',
      orderId: 'order-1',
      paymentId: 'payment-1',
    })).toEqual([
      { queryKey: ['v2', 'inventory', 'reservation', 'reservation-1'], exact: true },
      { queryKey: ['v2', 'inventory', 'reservations', 'list'] },
      { queryKey: ['v2', 'inventory', 'balances', 'list'] },
      { queryKey: ['v2', 'inventory', 'movements', 'list'] },
      { queryKey: ['v2', 'inventory', 'operation', 'operation-1'], exact: true },
      { queryKey: ['order', 'order-1'], exact: true },
      { queryKey: ['v2', 'payments', 'list'] },
      { queryKey: ['v2', 'payments', 'detail', 'payment-1'], exact: true },
    ]);
  });

  it('invalidates operation detail and reservation references without clearing unrelated v2 data', () => {
    expect(operationMutationInvalidations({ operationId: 'operation-1', reservationId: 'reservation-1' })).toEqual([
      { queryKey: ['v2', 'inventory', 'operation', 'operation-1'], exact: true },
      { queryKey: ['v2', 'inventory', 'balances', 'list'] },
      { queryKey: ['v2', 'inventory', 'movements', 'list'] },
      { queryKey: ['v2', 'inventory', 'reservations', 'list'] },
      { queryKey: ['v2', 'inventory', 'reservation', 'reservation-1'], exact: true },
    ]);
  });

  it('invalidates payment, order, reservation, balance, and movement views for review or reverse', () => {
    expect(paymentMutationInvalidations({ paymentId: 'payment-1', orderId: 'order-1' })).toEqual([
      { queryKey: ['v2', 'payments', 'list'] },
      { queryKey: ['v2', 'payments', 'detail', 'payment-1'], exact: true },
      { queryKey: ['order', 'order-1'], exact: true },
      { queryKey: ['v2', 'inventory', 'reservations', 'list'] },
      { queryKey: ['v2', 'inventory', 'reservation'] },
      { queryKey: ['v2', 'inventory', 'balances', 'list'] },
      { queryKey: ['v2', 'inventory', 'movements', 'list'] },
    ]);
  });
});
