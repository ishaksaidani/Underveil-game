import {
  getChat,
  postChat,
  vote,
  getGameState,
  listPublicRooms,
  createRoom,
  joinRoom,
  leaveRoom,
  startGame,
  getGameLogs,
  handlePlayerAction,
} from './game.logic.js';

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function unauthorized() {
  return json({ error: 'Unauthorized' }, 401);
}

export async function requireAuth(request, env) {
  const auth = request.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return null;

  try {
    const token = auth.slice(7);
    const { jwtVerify } = await import('jose');
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(env.JWT_SECRET)
    );
    return payload.userId;
  } catch {
    return null;
  }
}

export async function handleDevControls(request, env) {
  if (env.DEV_MODE !== 'true') {
    return json({ error: 'Dev controls disabled in production' }, 403);
  }

  const url = new URL(request.url);
  const method = request.method;

  try {
    // POST /api/dev/rooms/:roomId/skip-phase
    if (
      method === 'POST' &&
      url.pathname.match(/^\/api\/dev\/rooms\/([^/]+)\/skip-phase$/)
    ) {
      const roomId = url.pathname.split('/')[4];
      const room = await env.DB.prepare(
        `SELECT phase, status FROM rooms WHERE id = ?`
      )
        .bind(roomId)
        .first();
      if (!room) return json({ error: 'Room not found' }, 404);

      const phaseOrder = [
        'role_reveal',
        'discussion',
        'action',
        'voting',
        'results',
      ];
      const currentIndex = phaseOrder.indexOf(room.phase);
      const nextPhase = phaseOrder[currentIndex + 1] || 'discussion';

      const pastTime = new Date(Date.now() - 999999 * 1000).toISOString();
      await env.DB.prepare(
        `UPDATE rooms SET phase = ?, phase_started_at = ? WHERE id = ?`
      )
        .bind(nextPhase, pastTime, roomId)
        .run();

      return json({ success: true, skippedTo: nextPhase });
    }

    // POST /api/dev/rooms/:roomId/set-phase
    if (
      method === 'POST' &&
      url.pathname.match(/^\/api\/dev\/rooms\/([^/]+)\/set-phase$/)
    ) {
      const roomId = url.pathname.split('/')[4];
      const body = await request.json();
      const { phase } = body;

      const validPhases = [
        'role_reveal',
        'discussion',
        'action',
        'voting',
        'results',
      ];
      if (!validPhases.includes(phase)) {
        return json(
          {
            error: `Invalid phase. Must be one of: ${validPhases.join(', ')}`,
          },
          400
        );
      }

      const now = new Date().toISOString();
      await env.DB.prepare(
        `UPDATE rooms SET phase = ?, phase_started_at = ? WHERE id = ?`
      )
        .bind(phase, now, roomId)
        .run();

      return json({ success: true, phase });
    }

    // POST /api/dev/rooms/:roomId/freeze
    if (
      method === 'POST' &&
      url.pathname.match(/^\/api\/dev\/rooms\/([^/]+)\/freeze$/)
    ) {
      const roomId = url.pathname.split('/')[4];
      const body = await request.json().catch(() => ({}));
      const extraSeconds = body.extraSeconds || 0;
      const futureTime = new Date(
        Date.now() + extraSeconds * 1000
      ).toISOString();

      await env.DB.prepare(
        `UPDATE rooms SET phase_started_at = ? WHERE id = ?`
      )
        .bind(futureTime, roomId)
        .run();

      return json({
        success: true,
        frozenFor: `${extraSeconds}s extra added`,
      });
    }

    // POST /api/dev/rooms/:roomId/reset
    if (
      method === 'POST' &&
      url.pathname.match(/^\/api\/dev\/rooms\/([^/]+)\/reset$/)
    ) {
      const roomId = url.pathname.split('/')[4];

      await env.DB.prepare(
        `UPDATE rooms SET status = 'waiting', phase = 'waiting', round = 0, phase_started_at = NULL, winner_team = NULL, pending_winner = NULL, meta = '{}' WHERE id = ?`
      )
        .bind(roomId)
        .run();

      await env.DB.prepare(
        `UPDATE room_players SET role = 'pending', is_alive = 1 WHERE room_id = ?`
      )
        .bind(roomId)
        .run();
      await env.DB.prepare(`DELETE FROM votes WHERE room_id = ?`)
        .bind(roomId)
        .run();
      await env.DB.prepare(`DELETE FROM room_logs WHERE room_id = ?`)
        .bind(roomId)
        .run();
      await env.DB.prepare(`DELETE FROM round_actions WHERE room_id = ?`)
        .bind(roomId)
        .run();
      await env.DB.prepare(`DELETE FROM game_rounds WHERE room_id = ?`)
        .bind(roomId)
        .run();

      return json({ success: true, message: 'Room fully reset to lobby' });
    }

    // GET /api/dev/rooms/:roomId/status
    if (
      method === 'GET' &&
      url.pathname.match(/^\/api\/dev\/rooms\/([^/]+)\/status$/)
    ) {
      const roomId = url.pathname.split('/')[4];

      const room = await env.DB.prepare(
        `SELECT id, status, phase, round, phase_started_at, winner_team, pending_winner FROM rooms WHERE id = ?`
      )
        .bind(roomId)
        .first();

      if (!room) return json({ error: 'Room not found' }, 404);

      const { results: players } = await env.DB.prepare(
        `SELECT user_id, role, is_alive FROM room_players WHERE room_id = ?`
      )
        .bind(roomId)
        .all();

      const now = Math.floor(Date.now() / 1000);
      const started = room.phase_started_at
        ? Math.floor(new Date(room.phase_started_at).getTime() / 1000)
        : now;

      return json({
        room,
        players,
        elapsedSeconds: now - started,
        devMode: true,
      });
    }

    // GET /api/dev/timings
    if (method === 'GET' && url.pathname === '/api/dev/timings') {
      const dev = env.DEV_MODE === 'true';
      return json({
        mode: dev ? 'development' : 'production',
        timings: {
          ROLE_REVEAL_TIME: dev ? 20 : 5,
          DISCUSSION_TIME: dev ? 30 : 60,
          ACTION_TIME: dev ? 60 : 20,
          VOTING_TIME: dev ? 60 : 30,
          RESULT_TIME: dev ? 15 : 10,
        },
      });
    }

    return json({ error: 'Dev route not found' }, 404);
  } catch (err) {
    console.error('DEV CONTROL ERROR:', err);
    return json({ error: 'Dev control error', detail: err.message }, 500);
  }
}

export async function handleImposter(request, env) {
  const url = new URL(request.url);
  const method = request.method;

  try {
    // DEV ROUTES — must be before auth check
    if (url.pathname.startsWith('/api/dev/')) {
      return await handleDevControls(request, env);
    }

    if (method === 'GET' && url.pathname === '/api/rooms') {
      const result = await listPublicRooms(env);
      return json(result.rooms);
    }

    const userId = await requireAuth(request, env);
    if (!userId) return unauthorized();

    if (method === 'POST' && url.pathname === '/api/rooms/create') {
      const body = await request.json();
      const result = await createRoom(
        env,
        userId,
        body.name,
        body.isPrivate || false,
        body.theme || 'mafia',
        body.maxPlayers || 8
      );
      if (result.error) return json({ error: result.error }, result.status);
      return json({ roomId: result.roomId });
    }

    if (
      method === 'POST' &&
      url.pathname.match(/^\/api\/rooms\/([^/]+)\/join$/)
    ) {
      const roomId = url.pathname.split('/')[3];
      const result = await joinRoom(env, roomId, userId);
      if (result.error) return json({ error: result.error }, result.status);
      return json({ success: true });
    }

    if (
      method === 'POST' &&
      url.pathname.match(/^\/api\/rooms\/([^/]+)\/leave$/)
    ) {
      const roomId = url.pathname.split('/')[3];
      const result = await leaveRoom(env, roomId, userId);
      if (result.error) return json({ error: result.error }, result.status);
      return json({ success: true });
    }

    if (
      method === 'POST' &&
      url.pathname.match(/^\/api\/rooms\/([^/]+)\/start$/)
    ) {
      const roomId = url.pathname.split('/')[3];
      const result = await startGame(env, roomId, userId);
      if (result.error) return json({ error: result.error }, result.status);
      return json({ success: true });
    }

    if (
      method === 'POST' &&
      url.pathname.match(/^\/api\/rooms\/([^/]+)\/vote$/)
    ) {
      const roomId = url.pathname.split('/')[3];
      const body = await request.json();
      const result = await vote(env, roomId, userId, body.targetId);
      if (result.error) return json({ error: result.error }, result.status);
      return json({ success: true });
    }

    // SINGLE ABILITY ROUTE
    if (
      method === 'POST' &&
      url.pathname.match(/^\/api\/rooms\/([^/]+)\/action$/)
    ) {
      const roomId = url.pathname.split('/')[3];
      const body = await request.json();
      const result = await handlePlayerAction(env, roomId, userId, body);
      if (result?.error) return json({ error: result.error }, 400);
      return json(result);
    }

    if (
      method === 'GET' &&
      url.pathname.match(/^\/api\/rooms\/([^/]+)\/state$/)
    ) {
      const roomId = url.pathname.split('/')[3];
      const lang = url.searchParams.get('lang') || 'en';
      const result = await getGameState(env, roomId, userId, lang);
      if (result.error) return json({ error: result.error }, result.status);
      return json(result);
    }

    if (
      method === 'POST' &&
      url.pathname.match(/^\/api\/rooms\/([^/]+)\/chat$/)
    ) {
      const roomId = url.pathname.split('/')[3];
      const body = await request.json();
      const result = await postChat(env, roomId, userId, body.message);
      if (result.error) return json({ error: result.error }, result.status);
      return json({ success: true });
    }

    if (
      method === 'GET' &&
      url.pathname.match(/^\/api\/rooms\/([^/]+)\/chat$/)
    ) {
      const roomId = url.pathname.split('/')[3];
      const markRead = url.searchParams.get('markRead') === '1';
      const data = await getChat(env, roomId, userId, markRead);
      return json(data);
    }

    if (
      method === 'GET' &&
      url.pathname.match(/^\/api\/rooms\/([^/]+)\/logs$/)
    ) {
      const roomId = url.pathname.split('/')[3];
      const logs = await getGameLogs(env, roomId);
      return json(logs);
    }

    return json({ error: 'Not found' }, 404);
  } catch (err) {
    console.error('IMPOSTER ERROR:', err);
    return json({ error: 'Server error' }, 500);
  }
}
