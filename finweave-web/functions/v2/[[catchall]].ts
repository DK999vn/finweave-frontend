  import gateway, { type Env } from '../../../infra/cloudflare/worker-gateway';

  export const onRequest: PagesFunction<Env> = async (context) => {
    return gateway.fetch(context.request, context.env);
  };
