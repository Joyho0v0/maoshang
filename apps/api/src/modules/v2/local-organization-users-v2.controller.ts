import { Controller, Get, Param, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AuthorizationPrincipal } from '../identity/domain/authz.js';
import { IdentityV2ReadController } from '../identity/transport/identity-v2-read.controller.js';

type IdentityV2Request = FastifyRequest & { user?: AuthorizationPrincipal };

@Controller('api/v2')
export class LocalOrganizationUsersV2Controller {
  constructor(private readonly identityRead: IdentityV2ReadController) {}

  @Get('organizations/:organizationId/users')
  listOrganizationUsers(
    @Req() request: IdentityV2Request,
    @Param('organizationId') organizationId: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): ReturnType<IdentityV2ReadController['listOrganizationUsers']> {
    return this.identityRead.listOrganizationUsers(request, organizationId, reply);
  }
}
