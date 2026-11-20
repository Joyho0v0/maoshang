import { toDomainApiError } from './domain-api';
import { createFixtureInventoryApi } from './inventory-fixtures';

describe('Inventory / Receivables fixture boundaries', () => {
  it('uses hidden-resource semantics for forbidden reads', async () => {
    const api = createFixtureInventoryApi({ scenario: 'forbidden' });

    await expect(api.getPayment('00000000-0000-4000-8000-000000000701')).rejects.toMatchObject({
      problem: expect.objectContaining({ status: 403, title: '资源不存在或不可见。' }),
    });
  });

  it('prevents a payment submitter from reviewing their own payment', async () => {
    const api = createFixtureInventoryApi({ actorUserId: '00000000-0000-4000-8000-000000000002' });
    const payment = await api.getPayment('00000000-0000-4000-8000-000000000701');

    const error = await api.reviewPayment(payment.data.id, { action: 'APPROVE' }, payment.etag ?? '').catch((value: unknown) => value);
    expect(toDomainApiError(error).problem).toMatchObject({ status: 403, code: 'SELF_REVIEW_NOT_ALLOWED' });
  });

  it('keeps fixture failures in the same conflict vocabulary as production', async () => {
    const api = createFixtureInventoryApi({ scenario: 'conflict' });

    const error = await api.createPayment({
      orderId: '00000000-0000-4000-8000-000000000401',
      paymentType: 'DEPOSIT', amount: '1.0000', currency: 'CNY', method: 'CASH',
    }).catch((value: unknown) => value);
    expect(toDomainApiError(error).problem.status).toBe(409);
  });
});
