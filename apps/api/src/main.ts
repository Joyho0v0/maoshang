import 'reflect-metadata';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import { RequestMethod } from '@nestjs/common';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import { AppModule } from './app.module.js';
import { ProblemExceptionFilter } from './common/http/problem.filter.js';
import { loadRuntimeConfig, type RuntimeConfig } from './config/runtime-config.js';
import { RequestSafetyGuard } from './common/security/request-safety.guard.js';
import { AuthenticationGuard } from './modules/identity/transport/authentication.guard.js';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';
import { createContractValidator } from '../../../packages/contracts/openapi/runtime-validator.js';
import { ContractResponseValidationInterceptor } from './common/http/contract-response.interceptor.js';
import { normalizeRequestId } from './common/http/problem.js';
import { IdempotencyExecutionInterceptor } from './common/security/idempotency-execution.interceptor.js';
import { IDEMPOTENCY_REPOSITORY } from './modules/integration/idempotency/postgres-idempotency-repository.js';
import { FilesService } from './modules/files/application/files.service.js';
import type { AuthenticationProvider } from './modules/identity/application/session.service.js';
import { createV2RuntimeValidator } from '../../../packages/contracts/openapi/v2/runtime-validator.js';
import { createV2RuntimeValidator as createLocalV2RuntimeValidator } from '../../../packages/contracts/openapi/v2/review/2.2.5-review/runtime-validator.js';
import type { BusinessContractProfile } from './modules/v2/local-business-contract.js';

export async function createApp(options: { config?: RuntimeConfig; env?: Record<string, string | undefined>; authenticationProvider?: AuthenticationProvider; localBusinessContract?: BusinessContractProfile; workbenchRequestClock?: () => Date } = {}): Promise<NestFastifyApplication> {
  const config = options.config ?? loadRuntimeConfig(options.env);
  if (options.localBusinessContract === 'JOYHO40_LOCAL' && config.nodeEnv !== 'development' && config.nodeEnv !== 'test') throw new Error(config.nodeEnv === 'production' ? 'JOYHO40_LOCAL business contract is not allowed in production.' : 'JOYHO40_LOCAL business contract is allowed only in development and test.');
  const contractDocument = parse(await readFile(join(process.cwd(), 'packages/contracts/openapi/openapi.yaml'), 'utf8')) as Record<string, unknown>;
  const v2ContractDocument = parse(await readFile(join(process.cwd(), options.localBusinessContract === 'JOYHO40_LOCAL' ? 'packages/contracts/openapi/v2/review/2.2.5-review/openapi.yaml' : 'packages/contracts/openapi/v2/openapi.yaml'), 'utf8')) as Record<string, unknown>;
  const contractValidator = createContractValidator(contractDocument);
  const v2ContractValidator = options.localBusinessContract === 'JOYHO40_LOCAL' ? createLocalV2RuntimeValidator(v2ContractDocument) : createV2RuntimeValidator(v2ContractDocument);
  const app = await NestFactory.create<NestFastifyApplication>(AppModule.register(config, contractValidator, v2ContractValidator, options.authenticationProvider, options.localBusinessContract), new FastifyAdapter({ logger: false }));
  await app.register(cookie as unknown as Parameters<typeof app.register>[0]);
  app.getHttpAdapter().getInstance().addHook('onRequest', async (request) => {
    if (request.method.toUpperCase() !== 'GET' || request.url.split('?', 1)[0] !== '/api/v2/workbench/summary') return;
    const startedAt = (options.workbenchRequestClock ?? (() => new Date()))();
    (request as typeof request & { workbenchRequestStartedAt?: string }).workbenchRequestStartedAt = startedAt.toISOString();
  });
  app.setGlobalPrefix('api/v1', { exclude: [{ path: 'api/v2/{*path}', method: RequestMethod.ALL }] });
  app.useGlobalFilters(new ProblemExceptionFilter(contractValidator, v2ContractValidator, options.localBusinessContract ?? 'FORMAL_V2'));
  app.useGlobalGuards(app.get(AuthenticationGuard), app.get(RequestSafetyGuard));
  const files = app.get(FilesService);
  app.useGlobalInterceptors(
    new ContractResponseValidationInterceptor(contractValidator, v2ContractValidator, options.localBusinessContract ?? 'FORMAL_V2'),
    new IdempotencyExecutionInterceptor(app.get(IDEMPOTENCY_REPOSITORY), contractValidator, async (operationId, principal, request, stored) => {
      if (operationId !== 'createUploadIntent') return undefined;
      const fileId = stored.resource?.type === 'FILE' ? stored.resource.id : undefined;
      if (fileId === undefined) return undefined;
      return files.replayUploadIntent(principal, fileId, normalizeRequestId(request.headers['x-request-id']), stored);
    }),
  );
  return app;
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const app = await createApp();
    await app.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? '127.0.0.1');
  } catch (error) {
    process.stderr.write(error instanceof Error ? `${error.message}\n` : 'Unable to start API.\n');
    process.exitCode = 1;
  }
}
