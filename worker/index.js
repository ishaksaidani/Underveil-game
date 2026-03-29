import { register, login, verifyOtp, googleAuth, me, refresh, logout, getPublicProfile, updateProfile } from './auth.js';
import { handleImposter } from './game.routes.js';
import { handleStore } from './store.routes.js';
import { phaseEngine } from './game.logic.js';
import { RATE_LIMITS } from './config.js';

// ─── CORS Headers ───────────────────────────────────────────

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Max-Age': '86400',
  };
}

function withCors(response, request) {
  const headers = corsHeaders(request);
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }
  return response;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// ─── Rate Limiting ──────────────────────────────────────────

async function checkRateLimit(request, env) {
  if (!env.KV) return true;

  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const url = new URL(request.url);
  const path = url.pathname;

  const config = RATE_LIMITS[path] || RATE_LIMITS['default'];
  const key = `rl:${ip}:${path}`;

  try {
    const current = await env.KV.get(key);
    const count = current ? parseInt(current) : 0;

    if (count >= config.max) {
      return false;
    }

    await env.KV.put(key, String(count + 1), {
      expirationTtl: config.window,
    });

    return true;
  } catch {
    return true; // Allow on KV errors
  }
}

// ─── Main Fetch Handler ─────────────────────────────────────

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return withCors(new Response(null, { status: 204 }), request);
    }

    // Rate limiting
    const allowed = await checkRateLimit(request, env);
    if (!allowed) {
      return withCors(json({ error: 'Rate limit exceeded' }, 429), request);
    }

    try {
      let response;

      // ─── Auth Routes ─────────────────────────
      if (url.pathname === '/register' && request.method === 'POST') {
        response = await register(request, env);
      } else if (url.pathname === '/login' && request.method === 'POST') {
        response = await login(request, env);
      } else if (url.pathname === '/verify-otp' && request.method === 'POST') {
        response = await verifyOtp(request, env);
      } else if (url.pathname === '/auth/google' && request.method === 'POST') {
        response = await googleAuth(request, env);
      } else if (url.pathname === '/me' && request.method === 'GET') {
        response = await me(request, env);
      } else if (url.pathname === '/refresh' && request.method === 'POST') {
        response = await refresh(request, env);
      } else if (url.pathname === '/logout' && request.method === 'POST') {
        response = await logout();
      } else if (url.pathname === '/profile' && request.method === 'PUT') {
        response = await updateProfile(request, env);
      } else if (
        url.pathname.match(/^\/profile\/\d+$/) &&
        request.method === 'GET'
      ) {
        response = await getPublicProfile(request, env);

      // ─── Game Routes ─────────────────────────
      } else if (url.pathname.startsWith('/api/rooms') || url.pathname.startsWith('/api/dev/')) {
        response = await handleImposter(request, env);

      // ─── Store Routes ────────────────────────
      } else if (url.pathname.startsWith('/api/store')) {
        response = await handleStore(request, env);

      // ─── Health Check ────────────────────────
      } else if (url.pathname === '/api/health') {
        response = json({ status: 'ok', timestamp: new Date().toISOString() });

      // ─── SPA Fallback ────────────────────────
      } else {
        // Serve static files for the React SPA
        // The asset handler is configured via wrangler site config
        response = json({ error: 'Not found' }, 404);
      }

      return withCors(response, request);
    } catch (err) {
      console.error('UNHANDLED ERROR:', err);
      return withCors(
        json({ error: 'Internal server error', detail: err.message }, 500),
        request
      );
    }
  },

  // ─── Cron Trigger: Phase Engine ───────────────────────────
  async scheduled(event, env, ctx) {
    try {
      await phaseEngine(env);
    } catch (err) {
      console.error('PHASE ENGINE CRON ERROR:', err);
    }
  },
};
