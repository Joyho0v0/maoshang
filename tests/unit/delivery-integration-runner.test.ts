import { describe, expect, it } from 'vitest';
import { bootstrapForIntegrationFile, integrationFilesForRequest } from '../integration/run-isolated.js';

describe('Delivery isolated integration runner selection', () => {
  it('selects only the named integration file when requested', () => {
    const files = ['delivery-get-http-postgres.test.ts', 'tasks-api.integration.test.ts'];

    expect(integrationFilesForRequest(files, 'delivery-get-http-postgres.test.ts')).toEqual(['delivery-get-http-postgres.test.ts']);
    expect(integrationFilesForRequest(files, 'missing.test.ts')).toEqual([]);
    expect(integrationFilesForRequest(files, undefined)).toEqual(files);
    expect(integrationFilesForRequest(files, '   ')).toEqual(files);
  });

  it('bootstraps the Delivery HTTP test with the current 001 through 019 migration sequence', () => {
    expect(bootstrapForIntegrationFile('delivery-get-http-postgres.test.ts')).toEqual([
      '001', '002', '003', '004', '005', '006', '007', '008', '009',
      '010', '011', '012', '013', '014', '015', '016', '017', '018', '019',
    ]);
    expect(bootstrapForIntegrationFile('tasks-migrations-live-postgres.test.ts')).toEqual([]);
    expect(bootstrapForIntegrationFile('unregistered.test.ts')).toEqual([]);
  });
});
