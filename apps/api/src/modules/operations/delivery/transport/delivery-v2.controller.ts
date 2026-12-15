import { Controller, Get, Inject, Param, Req, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { formatEtag } from '../../../../common/http/etag.js';
import { principalOf, problemForBackend, requestIdOf, type BackendRequest } from '../../../../common/http/backend-controller.js';
import { DeliveryReadService } from '../application/delivery-read.service.js';

@Controller('api/v2')
export class DeliveryV2Controller {
  constructor(@Inject(DeliveryReadService) private readonly deliveries: DeliveryReadService) {}

  @Get('deliveries/:deliveryId')
  async get(
    @Req() request: BackendRequest,
    @Param('deliveryId') deliveryId: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<unknown> {
    try {
      const delivery = await this.deliveries.getDelivery(principalOf(request), deliveryId);
      reply
        .header('etag', formatEtag(delivery.version))
        .header('cache-control', 'no-store')
        .header('x-request-id', requestIdOf(request));
      return delivery;
    } catch (error) {
      throw problemForBackend(error, request, `/api/v2/deliveries/${deliveryId}`);
    }
  }
}
