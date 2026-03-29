import { roleActionMap, resolveActionPhase, getSpyResults, isPlayerSilenced, getMayorVotePower } from './roles/mafia.logic.js';
import { REWARDS, MIN_PLAYERS } from './config.js';

// ─── JSON helper ────────────────────────────────────────────

function json(data, status = 200) {
  return { ...data, status: status === 200 ? undefined : status };
}

// ─── Phase Durations (seconds) ──────────────────────────────

export function getPhaseDurations(env) {
  const dev = env.DEV_MODE === 'true';
  return {
    role_reveal: dev ? 20 : 5,
    discussion: dev ? 30 : 60,
    action: dev ? 60 : 20,
    voting: dev ? 60 : 30,
    results: dev ? 15 : 10,
  };
}

// ─── DB Helpers ─────────────────────────────────────────────

export async function getRoom(env, roomId) {
  return await env.DB.prepare(`SELECT * FROM rooms WHERE id = ?`)
    .bind(roomId)
    .first();
}

export async function getPlayer(env, roomId, userId) {
  return await env.DB.prepare(
    `SELECT * FROM room_players WHERE room_id = ? AND user_id = ?`
  )
    .bind(roomId, userId)
    .first();
}

export async function getRoomMeta(env, roomId) {
  const room = await getRoom(env, roomId);
  if (!room) return {};
  try {
    return JSON.parse(room.meta || '{}');
  } catch {
    return {};
  }
}

export async function setRoomMeta(env, roomId, meta) {
  await env.DB.prepare(`UPDATE rooms SET meta = ? WHERE id = ?`)
    .bind(JSON.stringify(meta), roomId)
    .run();
}

export async function getUserInfo(env, userId) {
  const user = await env.DB.prepare(
    `SELECT id, full_name, username, avatar FROM users WHERE id = ?`
  )
    .bind(userId)
    .first();
  if (!user) return { userId, userName: 'Unknown' };
  return {
    userId: user.id,
    userName: user.full_name?.split(/\s+/)[0] || user.username,
    username: user.username,
    avatar: user.avatar,
  };
}

export async function hasUsedAction(env, roomId, round, userId) {
  const existing = await env.DB.prepare(
    `SELECT id FROM round_actions WHERE room_id = ? AND round_number = ? AND imposter_id = ?`
  )
    .bind(roomId, round, userId)
    .first();
  return !!existing;
}

export async function recordAction(env, roomId, round, userId, targetId, actionType) {
  await env.DB.prepare(
    `INSERT INTO round_actions (room_id, round_number, imposter_id, target_id, action_type)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(roomId, round, userId, targetId, actionType)
    .run();
}

export async function logPublicEvent(env, roomId, eventType, eventData) {
  const room = await getRoom(env, roomId);
  await env.DB.prepare(
    `INSERT INTO room_logs (room_id, event_type, event_data, phase, round_number)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(roomId, eventType, JSON.stringify(eventData), room?.phase, room?.round)
    .run();
}

export async function logPrivateEvent(env, roomId, userId, eventType, eventData) {
  const room = await getRoom(env, roomId);
  await env.DB.prepare(
    `INSERT INTO room_logs (room_id, user_id, event_type, event_data, phase, round_number)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(roomId, String(userId), eventType, JSON.stringify(eventData), room?.phase, room?.round)
    .run();
}

// ─── Role Building ──────────────────────────────────────────

function buildRoles(playerCount, theme = 'mafia') {
  const imposterCount = Math.max(1, Math.floor(playerCount / 3));
  const civilianCount = playerCount - imposterCount;

  // Mafia (imposters) roles pool
  const imposterPool = [
    'mafia_001', // Godfather
    'mafia_002', // Mafioso
    'mafia_003', // Consigliere
    'mafia_004', // Blackmailer
    'mafia_005', // Framer
  ];

  // Town (civilian) roles pool
  const civilianPool = [
    'mafia_006', // Sheriff
    'mafia_007', // Doctor
    'mafia_008', // Vigilante
    'mafia_009', // Escort
    'mafia_010', // Lookout
    'mafia_011', // Mayor
    'mafia_012', // Medium
    'mafia_013', // Veteran
    'mafia_014', // Spy
  ];

  // Neutral pool (rare)
  const neutralPool = ['mafia_015']; // Serial Killer

  // Shuffle helper
  const shuffle = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  // Pick imposters
  const imposters = [];
  // Always include Godfather
  imposters.push('mafia_001');
  const shuffledOthers = shuffle(imposterPool.filter(r => r !== 'mafia_001'));
  for (let i = 0; i < imposterCount - 1 && i < shuffledOthers.length; i++) {
    imposters.push(shuffledOthers[i]);
  }

  // Pick civilians
  const shuffledCivilians = shuffle(civilianPool);
  const civilians = [];
  // Always include Sheriff and Doctor
  civilians.push('mafia_006', 'mafia_007');
  for (let i = 0; i < civilianCount - 2 && i < shuffledCivilians.length; i++) {
    const role = shuffledCivilians[i];
    if (role !== 'mafia_006' && role !== 'mafia_007' && !civilians.includes(role)) {
      civilians.push(role);
    }
  }

  // Fill remaining civilian slots
  while (civilians.length < civilianCount) {
    civilians.push('mafia_014'); // Spy as filler
  }

  // Optionally add Serial Killer for 8+ players
  let roles = [...imposters, ...civilians.slice(0, civilianCount)];
  if (playerCount >= 8 && Math.random() > 0.5) {
    // Replace last civilian with SK
    roles[roles.length - 1] = 'mafia_015';
  }

  return shuffle(roles);
}

// ─── Win Condition ──────────────────────────────────────────

export async function checkWin(env, roomId) {
  const { results: alive } = await env.DB.prepare(
    `SELECT rp.user_id, rp.role
     FROM room_players rp
     WHERE rp.room_id = ? AND rp.is_alive = 1`
  )
    .bind(roomId)
    .all();

  if (alive.length === 0) return 'civilians'; // Edge case

  const imposterRoles = ['mafia_001', 'mafia_002', 'mafia_003', 'mafia_004', 'mafia_005'];
  const neutralRoles = ['mafia_015'];

  const imposters = alive.filter((p) => imposterRoles.includes(p.role));
  const neutrals = alive.filter((p) => neutralRoles.includes(p.role));
  const civilians = alive.filter(
    (p) => !imposterRoles.includes(p.role) && !neutralRoles.includes(p.role)
  );

  // Serial Killer wins if last alive (or only neutrals remain)
  if (civilians.length === 0 && imposters.length === 0 && neutrals.length > 0) {
    return 'neutral';
  }

  // Imposters win when they equal or outnumber civilians (and no SK)
  if (imposters.length >= civilians.length && neutrals.length === 0) {
    return 'imposters';
  }

  // Also imposters win if imposters >= civilians + neutrals
  if (imposters.length > 0 && imposters.length >= civilians.length + neutrals.length) {
    return 'imposters';
  }

  // Civilians win if no imposters AND no SK
  if (imposters.length === 0 && neutrals.length === 0) {
    return 'civilians';
  }

  return null; // Game continues
}

// ─── Eliminate Player (from voting) ─────────────────────────

export async function eliminatePlayer(env, roomId, userId) {
  await env.DB.prepare(
    `UPDATE room_players SET is_alive = 0 WHERE room_id = ? AND user_id = ?`
  )
    .bind(roomId, userId)
    .run();

  const userInfo = await getUserInfo(env, userId);

  await logPublicEvent(env, roomId, 'vote_elimination', {
    targetId: userId,
    targetName: userInfo.userName,
    messageKey: 'voting.eliminated',
  });
}

// ─── Vote Processing ───────────────────────────────────────

export async function vote(env, roomId, voterId, targetId) {
  const room = await getRoom(env, roomId);
  if (!room) return { error: 'Room not found', status: 404 };
  if (room.phase !== 'voting') return { error: 'Not in voting phase', status: 400 };

  const voter = await getPlayer(env, roomId, voterId);
  if (!voter || !voter.is_alive) return { error: 'Not a valid voter', status: 403 };

  // Check if silenced
  const silenced = await isPlayerSilenced(env, roomId, voterId);
  if (silenced) return { error: 'You are silenced and cannot vote', status: 403 };

  // Check if already voted
  const existing = await env.DB.prepare(
    `SELECT id FROM votes WHERE room_id = ? AND voter_id = ? AND round_number = ?`
  )
    .bind(roomId, voterId, room.round)
    .first();

  if (existing) return { error: 'Already voted this round', status: 400 };

  // Validate target
  if (targetId !== -1) {
    const target = await getPlayer(env, roomId, targetId);
    if (!target || !target.is_alive) return { error: 'Invalid target', status: 400 };
  }

  // Get vote power (Mayor gets 3)
  const votePower = await getMayorVotePower(env, roomId, voterId);

  // Record vote(s)
  for (let i = 0; i < votePower; i++) {
    await env.DB.prepare(
      i === 0
        ? `INSERT INTO votes (room_id, voter_id, target_id, round_number) VALUES (?, ?, ?, ?)`
        : `INSERT INTO votes (room_id, voter_id, target_id, round_number) VALUES (?, ?, ?, ?)`
    )
      .bind(roomId, i === 0 ? voterId : -(voterId * 100 + i), targetId, room.round)
      .run();
  }

  // Try early resolution
  await tryEarlyVoteResolve(env, roomId);

  return { success: true };
}

async function tryEarlyVoteResolve(env, roomId) {
  const room = await getRoom(env, roomId);
  if (!room || room.phase !== 'voting') return;

  const { results: alivePlayers } = await env.DB.prepare(
    `SELECT user_id FROM room_players WHERE room_id = ? AND is_alive = 1`
  )
    .bind(roomId)
    .all();

  const { results: votes } = await env.DB.prepare(
    `SELECT voter_id, target_id FROM votes WHERE room_id = ? AND round_number = ?`
  )
    .bind(roomId, room.round)
    .all();

  // Count unique real voters (exclude mayor extra votes)
  const realVoterIds = new Set(votes.filter((v) => v.voter_id > 0).map((v) => v.voter_id));
  if (realVoterIds.size < alivePlayers.length) return; // Not everyone voted

  // All voted — resolve immediately
  await resolveVotes(env, roomId);

  // Advance phase to 'results' so phaseEngine doesn't call resolveVotes again
  const now = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE rooms SET phase = 'results', phase_started_at = ? WHERE id = ?`
  )
    .bind(now, roomId)
    .run();

  // Update game_rounds timestamps (same as advancePhase)
  await env.DB.prepare(
    `UPDATE game_rounds SET phase = 'results', results_started_at = ? WHERE room_id = ? AND round_number = ?`
  )
    .bind(now, roomId, room.round)
    .run();

  await logPublicEvent(env, roomId, 'phase_change', {
    from: 'voting',
    to: 'results',
    messageKey: 'phase.results',
  });
}

async function resolveVotes(env, roomId) {
  const room = await getRoom(env, roomId);
  if (!room) return;

  const { results: votes } = await env.DB.prepare(
    `SELECT voter_id, target_id FROM votes WHERE room_id = ? AND round_number = ?`
  )
    .bind(roomId, room.round)
    .all();

  // Count votes
  const tally = {};
  for (const v of votes) {
    tally[v.target_id] = (tally[v.target_id] || 0) + 1;
  }

  // Find max
  let maxVotes = 0;
  let maxTargets = [];
  for (const [tid, count] of Object.entries(tally)) {
    if (count > maxVotes) {
      maxVotes = count;
      maxTargets = [parseInt(tid)];
    } else if (count === maxVotes) {
      maxTargets.push(parseInt(tid));
    }
  }

  // Skip votes (-1) = no elimination
  if (maxTargets.length === 1 && maxTargets[0] !== -1) {
    await eliminatePlayer(env, roomId, maxTargets[0]);

    // Update game_rounds
    await env.DB.prepare(
      `UPDATE game_rounds SET eliminated_user_id = ? WHERE room_id = ? AND round_number = ?`
    )
      .bind(maxTargets[0], roomId, room.round)
      .run();
  } else {
    await logPublicEvent(env, roomId, 'vote_no_elimination', {
      messageKey: 'voting.noElimination',
      reason: maxTargets[0] === -1 ? 'skip_majority' : 'tie',
    });
  }

  // Check strike for non-voters
  const { results: alivePlayers } = await env.DB.prepare(
    `SELECT user_id FROM room_players WHERE room_id = ? AND is_alive = 1`
  )
    .bind(roomId)
    .all();

  const voterIds = new Set(votes.filter((v) => v.voter_id > 0).map((v) => v.voter_id));
  const meta = await getRoomMeta(env, roomId);
  meta.strikes = meta.strikes || {};

  for (const p of alivePlayers) {
    if (!voterIds.has(p.user_id)) {
      meta.strikes[p.user_id] = (meta.strikes[p.user_id] || 0) + 1;

      // 3 strikes = auto-eliminate
      if (meta.strikes[p.user_id] >= 3) {
        await eliminatePlayer(env, roomId, p.user_id);
        await logPublicEvent(env, roomId, 'strike_elimination', {
          targetId: p.user_id,
          messageKey: 'voting.strikeElimination',
        });
      }
    }
  }

  await setRoomMeta(env, roomId, meta);
}

// ─── Phase Engine ───────────────────────────────────────────

export async function phaseEngine(env) {
  // Find rooms that are actively playing
  const { results: rooms } = await env.DB.prepare(
    `SELECT id, phase, round, phase_started_at, pending_winner FROM rooms WHERE status = 'playing'`
  ).all();

  const durations = getPhaseDurations(env);
  const now = Math.floor(Date.now() / 1000);

  for (const room of rooms) {
    if (!room.phase_started_at) continue;

    const started = Math.floor(new Date(room.phase_started_at).getTime() / 1000);
    const elapsed = now - started;
    const duration = durations[room.phase];

    if (!duration || elapsed < duration) continue;

    // Time expired for this phase — advance
    try {
      await advancePhase(env, room);
    } catch (err) {
      console.error(`PHASE ENGINE ERROR for room ${room.id}:`, err);
    }
  }
}

async function advancePhase(env, room) {
  const phaseOrder = ['role_reveal', 'discussion', 'action', 'voting', 'results'];
  const currentIndex = phaseOrder.indexOf(room.phase);

  // After results, check win or start next round
  if (room.phase === 'results') {
    // Check win condition
    const winner = await checkWin(env, room.id);
    if (winner) {
      await finishGame(env, room.id, winner);
      return;
    }
    // Start next round
    await startNextRound(env, room.id);
    return;
  }

  // After voting phase, resolve votes
  if (room.phase === 'voting') {
    await resolveVotes(env, room.id);

    // Check win after elimination
    const winner = await checkWin(env, room.id);
    if (winner) {
      // Set pending winner, show in results
      await env.DB.prepare(
        `UPDATE rooms SET pending_winner = ? WHERE id = ?`
      )
        .bind(winner, room.id)
        .run();
    }
  }

  // After action phase, resolve night actions
  if (room.phase === 'action') {
    await resolveActionPhase(env, room.id);

    // Check win after kills
    const winner = await checkWin(env, room.id);
    if (winner) {
      await env.DB.prepare(
        `UPDATE rooms SET pending_winner = ? WHERE id = ?`
      )
        .bind(winner, room.id)
        .run();
    }
  }

  // Move to next phase
  const nextPhase = phaseOrder[currentIndex + 1];
  const now = new Date().toISOString();

  await env.DB.prepare(
    `UPDATE rooms SET phase = ?, phase_started_at = ? WHERE id = ?`
  )
    .bind(nextPhase, now, room.id)
    .run();

  // Update game_rounds timestamps
  const phaseField = `${nextPhase}_started_at`;
  if (['discussion', 'action', 'voting', 'results'].includes(nextPhase)) {
    await env.DB.prepare(
      `UPDATE game_rounds SET phase = ?, ${phaseField} = ? WHERE room_id = ? AND round_number = ?`
    )
      .bind(nextPhase, now, room.id, room.round)
      .run();
  }

  await logPublicEvent(env, room.id, 'phase_change', {
    from: room.phase,
    to: nextPhase,
    messageKey: `phase.${nextPhase}`,
  });
}

async function startNextRound(env, roomId) {
  const room = await getRoom(env, roomId);
  const nextRound = room.round + 1;
  const now = new Date().toISOString();

  await env.DB.prepare(
    `UPDATE rooms SET round = ?, phase = 'discussion', phase_started_at = ? WHERE id = ?`
  )
    .bind(nextRound, now, roomId)
    .run();

  await env.DB.prepare(
    `INSERT INTO game_rounds (room_id, round_number, phase, discussion_started_at)
     VALUES (?, ?, 'discussion', ?)`
  )
    .bind(roomId, nextRound, now)
    .run();

  await logPublicEvent(env, roomId, 'new_round', {
    round: nextRound,
    messageKey: 'game.newRound',
  });
}

// ─── Finish Game ────────────────────────────────────────────

export async function finishGame(env, roomId, winnerTeam) {
  const now = new Date().toISOString();

  await env.DB.prepare(
    `UPDATE rooms SET status = 'finished', phase = 'finished', winner_team = ?, phase_started_at = ? WHERE id = ?`
  )
    .bind(winnerTeam, now, roomId)
    .run();

  // Create multiplayer session
  const sessionResult = await env.DB.prepare(
    `INSERT INTO multiplayer_sessions (room_id, winner_team, ended_at) VALUES (?, ?, ?)`
  )
    .bind(roomId, winnerTeam, now)
    .run();

  const sessionId = sessionResult.meta?.last_row_id;
  if (!sessionId) return;

  const room = await getRoom(env, roomId);

  // Get all players
  const { results: players } = await env.DB.prepare(
    `SELECT rp.user_id, rp.role, rp.is_alive FROM room_players rp WHERE rp.room_id = ?`
  )
    .bind(roomId)
    .all();

  const imposterRoles = ['mafia_001', 'mafia_002', 'mafia_003', 'mafia_004', 'mafia_005'];
  const neutralRoles = ['mafia_015'];

  for (const player of players) {
    const faction = imposterRoles.includes(player.role)
      ? 'imposters'
      : neutralRoles.includes(player.role)
        ? 'neutral'
        : 'civilians';

    const didWin = faction === winnerTeam ? 1 : 0;
    const roundBonus = room.round || 1;

    const coinsEarned = didWin
      ? REWARDS.WIN_BASE + REWARDS.WIN_ROUND_BONUS * roundBonus
      : REWARDS.LOSE_BASE + REWARDS.LOSE_ROUND_BONUS * roundBonus;

    const xpEarned = didWin
      ? REWARDS.XP_WIN + REWARDS.XP_ROUND_BONUS * roundBonus
      : REWARDS.XP_LOSE + REWARDS.XP_ROUND_BONUS * roundBonus;

    // Insert result
    await env.DB.prepare(
      `INSERT INTO multiplayer_results (session_id, user_id, role, did_win, coins_earned, xp_earned)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(sessionId, player.user_id, player.role, didWin, coinsEarned, xpEarned)
      .run();

    // Update stats (skip bots)
    const user = await env.DB.prepare(`SELECT is_bot FROM users WHERE id = ?`)
      .bind(player.user_id)
      .first();

    if (!user?.is_bot) {
      await env.DB.prepare(
        `UPDATE user_stats SET
           coins = coins + ?,
           total_xp = total_xp + ?,
           games_played = games_played + 1,
           wins = wins + ?,
           losses = losses + ?,
           total_score = total_score + ?,
           updated_at = CURRENT_TIMESTAMP
         WHERE user_id = ?`
      )
        .bind(
          coinsEarned,
          xpEarned,
          didWin,
          didWin ? 0 : 1,
          didWin ? 10 : 2,
          player.user_id
        )
        .run();
    }
  }

  await logPublicEvent(env, roomId, 'game_over', {
    winner: winnerTeam,
    messageKey: `game.winner.${winnerTeam}`,
  });
}

// ─── Room Management ────────────────────────────────────────

export async function listPublicRooms(env) {
  const { results: rooms } = await env.DB.prepare(
    `SELECT r.id, r.name, r.theme, r.status, r.phase, r.max_players, r.is_private,
            r.created_at, r.leader_id, u.username AS leader_name,
            (SELECT COUNT(*) FROM room_players WHERE room_id = r.id) AS player_count
     FROM rooms r
     JOIN users u ON u.id = r.leader_id
     WHERE r.is_private = 0 AND r.status IN ('waiting', 'playing')
     ORDER BY r.created_at DESC
     LIMIT 50`
  ).all();

  return { rooms };
}

export async function createRoom(env, userId, name, isPrivate, theme, maxPlayers) {
  // Validate
  if (!name || name.length > 50) {
    return { error: 'Room name must be 1-50 characters', status: 400 };
  }
  if (maxPlayers < MIN_PLAYERS || maxPlayers > 20) {
    return { error: `Max players must be ${MIN_PLAYERS}-20`, status: 400 };
  }

  // Check if already in a room
  const existing = await env.DB.prepare(
    `SELECT rp.room_id FROM room_players rp
     JOIN rooms r ON r.id = rp.room_id
     WHERE rp.user_id = ? AND r.status IN ('waiting', 'playing')`
  )
    .bind(userId)
    .first();

  if (existing) {
    return { error: 'Already in a room', status: 400 };
  }

  const roomId = crypto.randomUUID().split('-')[0];

  await env.DB.prepare(
    `INSERT INTO rooms (id, leader_id, name, theme, is_private, max_players) VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(roomId, userId, name, theme || 'mafia', isPrivate ? 1 : 0, maxPlayers)
    .run();

  // Auto-join creator
  await env.DB.prepare(
    `INSERT INTO room_players (room_id, user_id) VALUES (?, ?)`
  )
    .bind(roomId, userId)
    .run();

  return { roomId };
}

export async function joinRoom(env, roomId, userId) {
  const room = await getRoom(env, roomId);
  if (!room) return { error: 'Room not found', status: 404 };
  if (room.status !== 'waiting') return { error: 'Game already started', status: 400 };

  // Check if already in a room
  const existing = await env.DB.prepare(
    `SELECT room_id FROM room_players rp
     JOIN rooms r ON r.id = rp.room_id
     WHERE rp.user_id = ? AND r.status IN ('waiting', 'playing')`
  )
    .bind(userId)
    .first();

  if (existing) {
    if (existing.room_id === roomId) return { error: 'Already in this room', status: 400 };
    return { error: 'Already in another room', status: 400 };
  }

  // Check capacity
  const { results: players } = await env.DB.prepare(
    `SELECT user_id FROM room_players WHERE room_id = ?`
  )
    .bind(roomId)
    .all();

  if (players.length >= room.max_players) {
    return { error: 'Room is full', status: 400 };
  }

  await env.DB.prepare(
    `INSERT INTO room_players (room_id, user_id) VALUES (?, ?)`
  )
    .bind(roomId, userId)
    .run();

  return { success: true };
}

export async function leaveRoom(env, roomId, userId) {
  const room = await getRoom(env, roomId);
  if (!room) return { error: 'Room not found', status: 404 };

  const player = await getPlayer(env, roomId, userId);
  if (!player) return { error: 'Not in this room', status: 400 };

  if (room.status === 'playing') {
    // Mark as dead during game
    await env.DB.prepare(
      `UPDATE room_players SET is_alive = 0 WHERE room_id = ? AND user_id = ?`
    )
      .bind(roomId, userId)
      .run();

    await logPublicEvent(env, roomId, 'player_left', {
      targetId: userId,
      messageKey: 'game.playerLeft',
    });

    // Check win condition after leaving
    const winner = await checkWin(env, roomId);
    if (winner) {
      await finishGame(env, roomId, winner);
    }

    return { success: true };
  }

  // In lobby, remove player
  await env.DB.prepare(
    `DELETE FROM room_players WHERE room_id = ? AND user_id = ?`
  )
    .bind(roomId, userId)
    .run();

  // If leader left, assign new leader or delete room
  if (room.leader_id === userId) {
    const newLeader = await env.DB.prepare(
      `SELECT user_id FROM room_players WHERE room_id = ? LIMIT 1`
    )
      .bind(roomId)
      .first();

    if (newLeader) {
      await env.DB.prepare(`UPDATE rooms SET leader_id = ? WHERE id = ?`)
        .bind(newLeader.user_id, roomId)
        .run();
    } else {
      // Delete empty room
      await env.DB.prepare(`DELETE FROM rooms WHERE id = ?`).bind(roomId).run();
    }
  }

  return { success: true };
}

// ─── Start Game ─────────────────────────────────────────────

export async function startGame(env, roomId, userId) {
  const room = await getRoom(env, roomId);
  if (!room) return { error: 'Room not found', status: 404 };
  if (room.leader_id !== userId) return { error: 'Only leader can start', status: 403 };
  if (room.status !== 'waiting') return { error: 'Game already started', status: 400 };

  const { results: players } = await env.DB.prepare(
    `SELECT user_id FROM room_players WHERE room_id = ?`
  )
    .bind(roomId)
    .all();

  if (players.length < MIN_PLAYERS) {
    return {
      error: `Need at least ${MIN_PLAYERS} players to start`,
      status: 400,
    };
  }

  // Build and assign roles
  const roles = buildRoles(players.length, room.theme);

  for (let i = 0; i < players.length; i++) {
    await env.DB.prepare(
      `UPDATE room_players SET role = ? WHERE room_id = ? AND user_id = ?`
    )
      .bind(roles[i], roomId, players[i].user_id)
      .run();
  }

  const now = new Date().toISOString();

  // Update room state
  await env.DB.prepare(
    `UPDATE rooms SET status = 'playing', phase = 'role_reveal', round = 1, phase_started_at = ? WHERE id = ?`
  )
    .bind(now, roomId)
    .run();

  // Create first game round
  await env.DB.prepare(
    `INSERT INTO game_rounds (room_id, round_number, phase) VALUES (?, 1, 'role_reveal')`
  )
    .bind(roomId)
    .run();

  await logPublicEvent(env, roomId, 'game_started', {
    playerCount: players.length,
    messageKey: 'game.started',
  });

  return { success: true };
}

// ─── Get Game State ─────────────────────────────────────────

export async function getGameState(env, roomId, userId, lang = 'en') {
  const room = await getRoom(env, roomId);
  if (!room) return { error: 'Room not found', status: 404 };

  const player = await getPlayer(env, roomId, userId);

  // Get all players with user info
  const { results: players } = await env.DB.prepare(
    `SELECT rp.user_id, rp.role, rp.is_alive, u.full_name, u.username, u.avatar
     FROM room_players rp
     JOIN users u ON u.id = rp.user_id
     WHERE rp.room_id = ?`
  )
    .bind(roomId)
    .all();

  // Build player list (hide roles for living enemies)
  const playerList = players.map((p) => {
    const isMe = p.user_id === userId;
    const showRole = isMe || !p.is_alive || room.phase === 'finished';

    return {
      userId: p.user_id,
      name: p.full_name?.split(/\s+/)[0] || p.username,
      username: p.username,
      avatar: p.avatar,
      isAlive: !!p.is_alive,
      role: showRole ? p.role : null,
      isMe,
    };
  });

  // Calculate time remaining
  const durations = getPhaseDurations(env);
  let timeRemaining = null;
  if (room.phase_started_at && durations[room.phase]) {
    const started = Math.floor(new Date(room.phase_started_at).getTime() / 1000);
    const now = Math.floor(Date.now() / 1000);
    timeRemaining = Math.max(0, durations[room.phase] - (now - started));
  }

  // Get votes for current round (during voting/results)
  let votes = [];
  if (room.phase === 'voting' || room.phase === 'results') {
    const { results: voteData } = await env.DB.prepare(
      `SELECT voter_id, target_id FROM votes WHERE room_id = ? AND round_number = ? AND voter_id > 0`
    )
      .bind(roomId, room.round)
      .all();
    votes = voteData;
  }

  // Get recent events
  const { results: events } = await env.DB.prepare(
    `SELECT * FROM room_logs
     WHERE room_id = ? AND (user_id IS NULL OR user_id = ?)
     ORDER BY id DESC LIMIT 50`
  )
    .bind(roomId, String(userId))
    .all();

  // Build response
  const state = {
    roomId: room.id,
    roomName: room.name,
    status: room.status,
    phase: room.phase,
    round: room.round,
    theme: room.theme,
    leaderId: room.leader_id,
    winnerTeam: room.winner_team,
    maxPlayers: room.max_players,
    timeRemaining,
    players: playerList,
    myRole: player?.role,
    myIsAlive: player ? !!player.is_alive : false,
    votes,
    events: events.map((e) => ({
      id: e.id,
      type: e.event_type,
      data: JSON.parse(e.event_data || '{}'),
      phase: e.phase,
      round: e.round_number,
      createdAt: e.created_at,
    })),
  };

  // Add spy results if player is spy and phase is results
  if (player?.role === 'mafia_014' && player.is_alive && room.phase === 'results') {
    state.spyResults = await getSpyResults(env, roomId, room.round);
  }

  return state;
}

// ─── Chat ───────────────────────────────────────────────────

export async function getChat(env, roomId, userId, markRead = false) {
  const player = await getPlayer(env, roomId, userId);

  const { results: messages } = await env.DB.prepare(
    `SELECT c.id, c.user_id, c.message, c.message_type, c.created_at,
            u.full_name, u.username, u.avatar
     FROM room_chat c
     JOIN users u ON u.id = c.user_id
     WHERE c.room_id = ?
     ORDER BY c.id ASC
     LIMIT 200`
  )
    .bind(roomId)
    .all();

  if (markRead && messages.length > 0) {
    const lastId = messages[messages.length - 1].id;
    await env.DB.prepare(
      `UPDATE room_players SET last_read_message_id = ? WHERE room_id = ? AND user_id = ?`
    )
      .bind(lastId, roomId, userId)
      .run();
  }

  return {
    messages: messages.map((m) => ({
      id: m.id,
      userId: m.user_id,
      message: m.message,
      type: m.message_type,
      name: m.full_name?.split(/\s+/)[0] || m.username,
      avatar: m.avatar,
      createdAt: m.created_at,
    })),
    unreadCount: player
      ? messages.filter((m) => m.id > (player.last_read_message_id || 0)).length
      : 0,
  };
}

export async function postChat(env, roomId, userId, message) {
  if (!message || message.length > 500) {
    return { error: 'Message must be 1-500 characters', status: 400 };
  }

  const room = await getRoom(env, roomId);
  if (!room) return { error: 'Room not found', status: 404 };

  const player = await getPlayer(env, roomId, userId);
  if (!player) return { error: 'Not in this room', status: 403 };

  // Only alive players can chat during discussion
  if (room.status === 'playing' && room.phase !== 'discussion' && room.phase !== 'waiting') {
    if (room.phase !== 'role_reveal') {
      return { error: 'Can only chat during discussion phase', status: 400 };
    }
  }

  if (room.status === 'playing' && !player.is_alive) {
    return { error: 'Dead players cannot chat', status: 403 };
  }

  // Check if silenced
  const silenced = await isPlayerSilenced(env, roomId, userId);
  if (silenced) {
    return { error: 'You are silenced', status: 403 };
  }

  await env.DB.prepare(
    `INSERT INTO room_chat (room_id, user_id, message) VALUES (?, ?, ?)`
  )
    .bind(roomId, userId, message)
    .run();

  return { success: true };
}

// ─── Game Logs ──────────────────────────────────────────────

export async function getGameLogs(env, roomId) {
  const { results: logs } = await env.DB.prepare(
    `SELECT * FROM room_logs WHERE room_id = ? AND user_id IS NULL ORDER BY id ASC`
  )
    .bind(roomId)
    .all();

  return logs.map((l) => ({
    id: l.id,
    type: l.event_type,
    data: JSON.parse(l.event_data || '{}'),
    phase: l.phase,
    round: l.round_number,
    createdAt: l.created_at,
  }));
}

// ─── Player Action Handler ─────────────────────────────────

export async function handlePlayerAction(env, roomId, userId, body) {
  const player = await getPlayer(env, roomId, userId);
  if (!player || !player.is_alive) {
    return { error: 'Not a valid player' };
  }

  const actionFn = roleActionMap[player.role];
  if (!actionFn) {
    return { error: 'No action available for your role' };
  }

  return await actionFn(env, roomId, userId, body.targetId);
}
