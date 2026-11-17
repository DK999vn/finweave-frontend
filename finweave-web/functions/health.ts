export const onRequest: PagesFunction<{ UPSTREAM_BACKEND_URL?: string }> = async (context) => {
  const upstream = context.env.UPSTREAM_BACKEND_URL || 'https://paper-retired-valve-swing.trycloudflare.com';
  const targetUrl = new URL('/health', upstream);
  return fetch(targetUrl.toString());
};
