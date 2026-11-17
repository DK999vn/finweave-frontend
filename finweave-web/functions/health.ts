export const onRequest: PagesFunction<{ UPSTREAM_BACKEND_URL?: string }> = async (context) => {
  const upstream = context.env.UPSTREAM_BACKEND_URL || 'https://thoroughly-essay-applying-distributors.trycloudflare.com';
  const targetUrl = new URL('/health', upstream);
  return fetch(targetUrl.toString());
};
