import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import type { Config } from './config.ts';
import type { Identity } from './identity.ts';
import type { Delivery } from './replay.ts';
import { ApiError, fail } from './errors.ts';
import { unitOfWork } from './uow.ts';

export interface ResendMailSink {
  send(mail: NonNullable<Delivery['mail']>): Promise<void>;
}

/** Registers POST /v2/auth/resend-otp enforcing 60s cooldown & 3/10m rate limit via Identity. */
export function registerAuthResendRoute(
  app: FastifyInstance,
  deps: { pool: Pool; config: Config; identity: Identity; mail: ResendMailSink },
): void {
  const { pool, config, identity, mail } = deps;
  app.post('/v2/auth/resend-otp', async (http, res) => {
    if (config.profile !== 'user') fail('FORBIDDEN', 403);
    if (http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body && typeof http.body === 'object' ? http.body : {}) as { challengeId?: unknown };
    const challengeId = typeof body.challengeId === 'string' ? body.challengeId.trim() : '';
    const delivery = await unitOfWork(pool, async (tx) => identity.resendChallenge(tx, challengeId));
    if (delivery instanceof ApiError) throw delivery;
    if (delivery.mail) await mail.send(delivery.mail);
    return res.code(200).send({
      challengeId: delivery.data?.challengeId,
      expiresAt: delivery.data?.expiresAt,
      resent: true,
    });
  });
}
