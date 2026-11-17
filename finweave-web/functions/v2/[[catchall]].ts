export const onRequest: PagesFunction<{ UPSTREAM_BACKEND_URL?: string }> = async (context) => {
  const url = new URL(context.request.url);
  const upstream = context.env.UPSTREAM_BACKEND_URL || 'https://thoroughly-essay-applying-distributors.trycloudflare.com';
  const targetUrl = new URL(url.pathname + url.search, upstream);

  const proxyHeaders = new Headers(context.request.headers);
  proxyHeaders.set('Origin', 'http://127.0.0.1:4310');

  const proxyReq = new Request(targetUrl.toString(), {
    method: context.request.method,
    headers: proxyHeaders,
    body: context.request.body,
    redirect: 'manual',
  });

  const res = await fetch(proxyReq);
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers: res.headers,
  });
};
