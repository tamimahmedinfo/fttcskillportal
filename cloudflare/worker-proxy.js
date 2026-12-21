/**
 * Cloudflare Worker reverse proxy for skillportal.fttc.workers.dev
 *
 * Setup in Cloudflare Workers Dashboard:
 * 1. Add Environment Variable (Settings -> Variables and Secrets):
 *    BACKEND_URL = https://your-deployed-node-backend.example.com
 *    (Must be a host running server.ts, NOT a static-only host.)
 * 2. Keep Static Assets binding named `ASSETS` pointing to `./dist`.
 * 3. In Firebase Console -> Authentication -> Settings -> Authorized domains,
 *    add `skillportal.fttc.workers.dev`.
 */

export default {
  async fetch(request, env) {
    const incomingUrl = new URL(request.url);

    // Forward all backend API requests to the Node/Express server (server.ts)
    if (incomingUrl.pathname.startsWith('/api/')) {
      const rawBackend = String(env.BACKEND_URL || '').trim().replace(/\/+$/, '');
      if (!rawBackend) {
        return new Response(
          JSON.stringify({
            status: 'error',
            code: 'BACKEND_URL_MISSING',
            message:
              'Cloudflare Worker-এ BACKEND_URL সেট করা হয়নি। Settings -> Variables-এ আপনার Express ব্যাকএন্ড URL যোগ করুন।',
          }),
          {
            status: 503,
            headers: { 'content-type': 'application/json; charset=utf-8' },
          }
        );
      }

      const targetBase = new URL(rawBackend);
      const targetUrl = new URL(incomingUrl.pathname + incomingUrl.search, targetBase);

      const headers = new Headers(request.headers);
      headers.set('host', targetBase.host);
      headers.set('x-forwarded-host', incomingUrl.host);
      headers.set('x-forwarded-proto', incomingUrl.protocol.replace(':', ''));

      const init = {
        method: request.method,
        headers,
        redirect: 'manual',
      };

      if (request.method !== 'GET' && request.method !== 'HEAD') {
        init.body = request.body;
      }

      try {
        const upstreamRes = await fetch(targetUrl.toString(), init);
        return new Response(upstreamRes.body, {
          status: upstreamRes.status,
          statusText: upstreamRes.statusText,
          headers: upstreamRes.headers,
        });
      } catch {
        return new Response(
          JSON.stringify({
            status: 'error',
            code: 'BACKEND_UNREACHABLE',
            message: 'ব্যাকএন্ড সার্ভারে সংযোগ করা যায়নি। BACKEND_URL এবং সার্ভার স্ট্যাটাস যাচাই করুন।',
          }),
          {
            status: 502,
            headers: { 'content-type': 'application/json; charset=utf-8' },
          }
        );
      }
    }

    // Serve static files from Vite dist/ with SPA fallback
    if (env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      if (assetRes.status !== 404) {
        return assetRes;
      }
      if (request.method === 'GET') {
        const indexUrl = new URL('/index.html', incomingUrl.origin);
        return env.ASSETS.fetch(new Request(indexUrl.toString(), request));
      }
      return assetRes;
    }

    return new Response('ASSETS binding is not configured.', { status: 500 });
  },
};
