import {
  getRoom,
  getPlayer,
  getRoomMeta,
  setRoomMeta,
  getUserInfo,
  hasUsedAction,
  recordAction,
  logPublicEvent,
  logPrivateEvent,
} from '../game.logic.js';

/* =========================================================
   MAFIA_001: GODFATHER — Kill + appears innocent
========================================================= */
export async function mafia_001(env, roomId, userId, targetId) {
  const room = await getRoom(env, roomId);
  if (!room || room.phase !== 'action') return { error: 'Invalid phase' };

  const player = await getPlayer(env, roomId, userId);
  if (!player || !player.is_alive || player.role !== 'mafia_001') {
    return { error: 'Unauthorized' };
  }

  if (!targetId) return { error: 'Target required' };
  if (await hasUsedAction(env, roomId, room.round, userId)) {
    return { error: 'Action already used' };
  }

  const target = await getPlayer(env, roomId, targetId);
  if (!target || !target.is_alive) return { error: 'Invalid target' };

  const targetInfo = await getUserInfo(env, targetId);
  const meta = await getRoomMeta(env, roomId);

  // Check if role-blocked
  if (meta.roleBlocked?.includes(userId)) {
    await recordAction(env, roomId, room.round, userId, targetId, 'kill_blocked');
    await logPrivateEvent(env, roomId, userId, 'action_result', {
      action: 'kill',
      outcome: 'blocked',
      messageKey: 'common.action.roleBlocked',
    });
    return { success: true, message: 'You were role-blocked!' };
  }

  // Check if target is protected
  if (meta.protectedPlayer === targetId) {
    await recordAction(env, roomId, room.round, userId, targetId, 'kill_saved');
    await logPrivateEvent(env, roomId, userId, 'action_result', {
      action: 'kill',
      outcome: 'blocked',
      messageKey: 'common.action.targetProtected',
    });
    return { success: true, message: 'Your target was protected!' };
  }

  // Check if target is Veteran on alert
  if (meta.onAlert?.includes(targetId)) {
    await recordAction(env, roomId, room.round, targetId, userId, 'veteran_counter');
    await logPrivateEvent(env, roomId, userId, 'action_result', {
      action: 'kill',
      outcome: 'countered',
      messageKey: 'mafia.godfather.killedByVeteran',
    });
    return { success: true, message: 'Your target was a Veteran on alert! You were killed!' };
  }

  await recordAction(env, roomId, room.round, userId, targetId, 'kill');

  await logPrivateEvent(env, roomId, userId, 'action_result', {
    action: 'kill',
    outcome: 'pending',
    messageKey: 'mafia.godfather.orderKill',
  });

  return {
    success: true,
    message: `You ordered a hit on ${targetInfo.userName}.`,
  };
}

/* =========================================================
   MAFIA_002: MAFIOSO — Kill (backup killer)
========================================================= */
export async function mafia_002(env, roomId, userId, targetId) {
  const room = await getRoom(env, roomId);
  if (!room || room.phase !== 'action') return { error: 'Invalid phase' };

  const player = await getPlayer(env, roomId, userId);
  if (!player || !player.is_alive || player.role !== 'mafia_002') {
    return { error: 'Unauthorized' };
  }

  if (!targetId) return { error: 'Target required' };
  if (await hasUsedAction(env, roomId, room.round, userId)) {
    return { error: 'Action already used' };
  }

  const target = await getPlayer(env, roomId, targetId);
  if (!target || !target.is_alive) return { error: 'Invalid target' };

  const targetInfo = await getUserInfo(env, targetId);
  const meta = await getRoomMeta(env, roomId);

  if (meta.roleBlocked?.includes(userId)) {
    await recordAction(env, roomId, room.round, userId, targetId, 'kill_blocked');
    await logPrivateEvent(env, roomId, userId, 'action_result', {
      action: 'kill',
      outcome: 'blocked',
      messageKey: 'common.action.roleBlocked',
    });
    return { success: true, message: 'You were role-blocked!' };
  }

  if (meta.protectedPlayer === targetId) {
    await recordAction(env, roomId, room.round, userId, targetId, 'kill_saved');
    await logPrivateEvent(env, roomId, userId, 'action_result', {
      action: 'kill',
      outcome: 'blocked',
      messageKey: 'common.action.targetProtected',
    });
    return { success: true, message: 'Your target was protected!' };
  }

  if (meta.onAlert?.includes(targetId)) {
    await recordAction(env, roomId, room.round, targetId, userId, 'veteran_counter');
    return { success: true, message: 'Your target was a Veteran on alert!' };
  }

  await recordAction(env, roomId, room.round, userId, targetId, 'kill');
  await logPrivateEvent(env, roomId, userId, 'action_result', {
    action: 'kill',
    outcome: 'pending',
    messageKey: 'mafia.mafioso.kill',
  });

  return { success: true, message: `You attacked ${targetInfo.userName}.` };
}

/* =========================================================
   MAFIA_003: CONSIGLIERE — Investigate exact role
========================================================= */
export async function mafia_003(env, roomId, userId, targetId) {
  const room = await getRoom(env, roomId);
  if (!room || room.phase !== 'action') return { error: 'Invalid phase' };

  const player = await getPlayer(env, roomId, userId);
  if (!player || !player.is_alive || player.role !== 'mafia_003') {
    return { error: 'Unauthorized' };
  }

  if (!targetId) return { error: 'Target required' };
  if (await hasUsedAction(env, roomId, room.round, userId)) {
    return { error: 'Action already used' };
  }

  const target = await getPlayer(env, roomId, targetId);
  if (!target || !target.is_alive) return { error: 'Invalid target' };

  const meta = await getRoomMeta(env, roomId);

  if (meta.roleBlocked?.includes(userId)) {
    await recordAction(env, roomId, room.round, userId, targetId, 'investigate_blocked');
    return { success: true, message: 'You were role-blocked!' };
  }

  await recordAction(env, roomId, room.round, userId, targetId, 'investigate_exact');

  const targetInfo = await getUserInfo(env, targetId);
  await logPrivateEvent(env, roomId, userId, 'action_result', {
    action: 'investigate',
    outcome: 'success',
    targetRole: target.role,
    messageKey: 'mafia.consigliere.result',
  });

  return {
    success: true,
    message: `${targetInfo.userName} is a ${target.role}.`,
    role: target.role,
  };
}

/* =========================================================
   MAFIA_004: BLACKMAILER — Silence target
========================================================= */
export async function mafia_004(env, roomId, userId, targetId) {
  const room = await getRoom(env, roomId);
  if (!room || room.phase !== 'action') return { error: 'Invalid phase' };

  const player = await getPlayer(env, roomId, userId);
  if (!player || !player.is_alive || player.role !== 'mafia_004') {
    return { error: 'Unauthorized' };
  }

  if (!targetId) return { error: 'Target required' };
  if (await hasUsedAction(env, roomId, room.round, userId)) {
    return { error: 'Action already used' };
  }

  const target = await getPlayer(env, roomId, targetId);
  if (!target || !target.is_alive) return { error: 'Invalid target' };

  const meta = await getRoomMeta(env, roomId);

  if (meta.roleBlocked?.includes(userId)) {
    await recordAction(env, roomId, room.round, userId, targetId, 'silence_blocked');
    return { success: true, message: 'You were role-blocked!' };
  }

  meta.silencedPlayers = meta.silencedPlayers || [];
  meta.silencedPlayers.push({
    userId: targetId,
    untilRound: room.round + 1,
  });
  await setRoomMeta(env, roomId, meta);

  await recordAction(env, roomId, room.round, userId, targetId, 'silence');

  const targetInfo = await getUserInfo(env, targetId);
  await logPrivateEvent(env, roomId, userId, 'action_result', {
    action: 'silence',
    outcome: 'success',
    messageKey: 'mafia.blackmailer.silenced',
  });

  return {
    success: true,
    message: `${targetInfo.userName} has been silenced for the next round.`,
  };
}

/* =========================================================
   MAFIA_005: FRAMER — Frame target
========================================================= */
export async function mafia_005(env, roomId, userId, targetId) {
  const room = await getRoom(env, roomId);
  if (!room || room.phase !== 'action') return { error: 'Invalid phase' };

  const player = await getPlayer(env, roomId, userId);
  if (!player || !player.is_alive || player.role !== 'mafia_005') {
    return { error: 'Unauthorized' };
  }

  if (!targetId) return { error: 'Target required' };
  if (await hasUsedAction(env, roomId, room.round, userId)) {
    return { error: 'Action already used' };
  }

  const target = await getPlayer(env, roomId, targetId);
  if (!target || !target.is_alive) return { error: 'Invalid target' };

  const meta = await getRoomMeta(env, roomId);

  if (meta.roleBlocked?.includes(userId)) {
    await recordAction(env, roomId, room.round, userId, targetId, 'frame_blocked');
    return { success: true, message: 'You were role-blocked!' };
  }

  meta.framedPlayers = meta.framedPlayers || [];
  if (!meta.framedPlayers.includes(targetId)) {
    meta.framedPlayers.push(targetId);
  }
  await setRoomMeta(env, roomId, meta);

  await recordAction(env, roomId, room.round, userId, targetId, 'frame');

  const targetInfo = await getUserInfo(env, targetId);
  await logPrivateEvent(env, roomId, userId, 'action_result', {
    action: 'frame',
    outcome: 'success',
    messageKey: 'mafia.framer.framed',
  });

  return {
    success: true,
    message: `${targetInfo.userName} has been framed.`,
  };
}

/* =========================================================
   MAFIA_006: SHERIFF — Investigate alignment
========================================================= */
export async function mafia_006(env, roomId, userId, targetId) {
  const room = await getRoom(env, roomId);
  if (!room || room.phase !== 'action') return { error: 'Invalid phase' };

  const player = await getPlayer(env, roomId, userId);
  if (!player || !player.is_alive || player.role !== 'mafia_006') {
    return { error: 'Unauthorized' };
  }

  if (!targetId) return { error: 'Target required' };
  if (await hasUsedAction(env, roomId, room.round, userId)) {
    return { error: 'Action already used' };
  }

  const target = await getPlayer(env, roomId, targetId);
  if (!target || !target.is_alive) return { error: 'Invalid target' };

  const meta = await getRoomMeta(env, roomId);

  if (meta.roleBlocked?.includes(userId)) {
    await recordAction(env, roomId, room.round, userId, targetId, 'investigate_blocked');
    return { success: true, message: 'You were role-blocked!' };
  }

  await recordAction(env, roomId, room.round, userId, targetId, 'investigate');

  const imposterRoles = ['mafia_001', 'mafia_002', 'mafia_003', 'mafia_004', 'mafia_005'];
  const targetInfo = await getUserInfo(env, targetId);

  // Godfather appears innocent
  let isSuspicious = imposterRoles.includes(target.role) && target.role !== 'mafia_001';

  // Check framing
  if (meta.framedPlayers?.includes(targetId)) {
    isSuspicious = true;
  }

  const result = isSuspicious ? 'suspicious' : 'innocent';

  await logPrivateEvent(env, roomId, userId, 'action_result', {
    action: 'investigate',
    outcome: result,
    targetName: targetInfo.userName,
    messageKey: `town.sheriff.${result}`,
  });

  return {
    success: true,
    message: `${targetInfo.userName} appears ${result}.`,
    result,
  };
}

/* =========================================================
   MAFIA_007: DOCTOR — Protect target
========================================================= */
export async function mafia_007(env, roomId, userId, targetId) {
  const room = await getRoom(env, roomId);
  if (!room || room.phase !== 'action') return { error: 'Invalid phase' };

  const player = await getPlayer(env, roomId, userId);
  if (!player || !player.is_alive || player.role !== 'mafia_007') {
    return { error: 'Unauthorized' };
  }

  if (!targetId) return { error: 'Target required' };
  if (await hasUsedAction(env, roomId, room.round, userId)) {
    return { error: 'Action already used' };
  }

  const target = await getPlayer(env, roomId, targetId);
  if (!target || !target.is_alive) return { error: 'Invalid target' };

  const meta = await getRoomMeta(env, roomId);

  if (meta.roleBlocked?.includes(userId)) {
    await recordAction(env, roomId, room.round, userId, targetId, 'heal_blocked');
    return { success: true, message: 'You were role-blocked!' };
  }

  // Cannot self-heal twice in a row
  if (targetId === userId && meta.lastSelfHeal === room.round - 1) {
    return { error: 'Cannot self-heal two nights in a row' };
  }

  // Cannot heal revealed Mayor
  if (meta.mayorRevealed === targetId) {
    return { error: 'Cannot heal the revealed Mayor' };
  }

  meta.protectedPlayer = targetId;
  if (targetId === userId) meta.lastSelfHeal = room.round;
  await setRoomMeta(env, roomId, meta);

  await recordAction(env, roomId, room.round, userId, targetId, 'heal');

  const targetInfo = await getUserInfo(env, targetId);
  await logPrivateEvent(env, roomId, userId, 'action_result', {
    action: 'heal',
    outcome: 'success',
    messageKey: 'town.doctor.healed',
  });

  return {
    success: true,
    message: targetId === userId
      ? 'You healed yourself tonight.'
      : `You are protecting ${targetInfo.userName} tonight.`,
  };
}

/* =========================================================
   MAFIA_008: VIGILANTE — Kill target (dies if civilian)
========================================================= */
export async function mafia_008(env, roomId, userId, targetId) {
  const room = await getRoom(env, roomId);
  if (!room || room.phase !== 'action') return { error: 'Invalid phase' };

  const player = await getPlayer(env, roomId, userId);
  if (!player || !player.is_alive || player.role !== 'mafia_008') {
    return { error: 'Unauthorized' };
  }

  if (!targetId) return { error: 'Target required' };
  if (await hasUsedAction(env, roomId, room.round, userId)) {
    return { error: 'Action already used' };
  }

  const target = await getPlayer(env, roomId, targetId);
  if (!target || !target.is_alive) return { error: 'Invalid target' };

  const meta = await getRoomMeta(env, roomId);

  if (meta.roleBlocked?.includes(userId)) {
    await recordAction(env, roomId, room.round, userId, targetId, 'vigilante_blocked');
    return { success: true, message: 'You were role-blocked!' };
  }

  if (meta.protectedPlayer === targetId) {
    await recordAction(env, roomId, room.round, userId, targetId, 'vigilante_saved');
    return { success: true, message: 'Your target was protected!' };
  }

  if (meta.onAlert?.includes(targetId)) {
    await recordAction(env, roomId, room.round, targetId, userId, 'veteran_counter');
    return { success: true, message: 'Your target was a Veteran on alert!' };
  }

  // Check if target is civilian (will cause guilt death next round)
  const imposterRoles = ['mafia_001', 'mafia_002', 'mafia_003', 'mafia_004', 'mafia_005'];
  const neutralRoles = ['mafia_015'];
  if (!imposterRoles.includes(target.role) && !neutralRoles.includes(target.role)) {
    meta.guiltyVigilante = userId;
    await setRoomMeta(env, roomId, meta);
  }

  await recordAction(env, roomId, room.round, userId, targetId, 'vigilante_kill');

  const targetInfo = await getUserInfo(env, targetId);
  await logPrivateEvent(env, roomId, userId, 'action_result', {
    action: 'kill',
    outcome: 'pending',
    messageKey: 'town.vigilante.shot',
  });

  return { success: true, message: `You shot ${targetInfo.userName}.` };
}

/* =========================================================
   MAFIA_009: ESCORT — Role-block target
========================================================= */
export async function mafia_009(env, roomId, userId, targetId) {
  const room = await getRoom(env, roomId);
  if (!room || room.phase !== 'action') return { error: 'Invalid phase' };

  const player = await getPlayer(env, roomId, userId);
  if (!player || !player.is_alive || player.role !== 'mafia_009') {
    return { error: 'Unauthorized' };
  }

  if (!targetId) return { error: 'Target required' };
  if (await hasUsedAction(env, roomId, room.round, userId)) {
    return { error: 'Action already used' };
  }

  const target = await getPlayer(env, roomId, targetId);
  if (!target || !target.is_alive) return { error: 'Invalid target' };

  const meta = await getRoomMeta(env, roomId);

  // Check if target is SK (SK retaliates)
  if (target.role === 'mafia_015') {
    await recordAction(env, roomId, room.round, userId, targetId, 'roleblock');
    await recordAction(env, roomId, room.round, targetId, userId, 'sk_retaliation');
    await logPrivateEvent(env, roomId, userId, 'action_result', {
      action: 'roleblock',
      outcome: 'killed',
      messageKey: 'town.escort.killedBySK',
    });
    return { success: true, message: 'You distracted your target...' };
  }

  meta.roleBlocked = meta.roleBlocked || [];
  if (!meta.roleBlocked.includes(targetId)) {
    meta.roleBlocked.push(targetId);
  }
  await setRoomMeta(env, roomId, meta);

  await recordAction(env, roomId, room.round, userId, targetId, 'roleblock');

  const targetInfo = await getUserInfo(env, targetId);
  await logPrivateEvent(env, roomId, userId, 'action_result', {
    action: 'roleblock',
    outcome: 'success',
    messageKey: 'town.escort.blocked',
  });

  return { success: true, message: `You distracted ${targetInfo.userName}.` };
}

/* =========================================================
   MAFIA_010: LOOKOUT — Watch target
========================================================= */
export async function mafia_010(env, roomId, userId, targetId) {
  const room = await getRoom(env, roomId);
  if (!room || room.phase !== 'action') return { error: 'Invalid phase' };

  const player = await getPlayer(env, roomId, userId);
  if (!player || !player.is_alive || player.role !== 'mafia_010') {
    return { error: 'Unauthorized' };
  }

  if (!targetId) return { error: 'Target required' };
  if (await hasUsedAction(env, roomId, room.round, userId)) {
    return { error: 'Action already used' };
  }

  const target = await getPlayer(env, roomId, targetId);
  if (!target || !target.is_alive) return { error: 'Invalid target' };

  const meta = await getRoomMeta(env, roomId);

  if (meta.roleBlocked?.includes(userId)) {
    await recordAction(env, roomId, room.round, userId, targetId, 'watch_blocked');
    return { success: true, message: 'You were role-blocked!' };
  }

  meta.lookoutTargets = meta.lookoutTargets || [];
  meta.lookoutTargets.push({
    lookoutId: userId,
    watchingId: targetId,
    round: room.round,
  });
  await setRoomMeta(env, roomId, meta);

  await recordAction(env, roomId, room.round, userId, targetId, 'watch');

  const targetInfo = await getUserInfo(env, targetId);
  await logPrivateEvent(env, roomId, userId, 'action_result', {
    action: 'watch',
    outcome: 'watching',
    messageKey: 'town.lookout.watching',
  });

  return { success: true, message: `You are watching ${targetInfo.userName}'s house tonight.` };
}

/* =========================================================
   MAFIA_011: MAYOR — Reveal (voting phase, one-time)
========================================================= */
export async function mafia_011(env, roomId, userId) {
  const room = await getRoom(env, roomId);
  if (!room || room.phase !== 'voting') {
    return { error: 'Can only reveal during voting phase' };
  }

  const player = await getPlayer(env, roomId, userId);
  if (!player || !player.is_alive || player.role !== 'mafia_011') {
    return { error: 'Unauthorized' };
  }

  const meta = await getRoomMeta(env, roomId);

  if (meta.mayorRevealed === userId) {
    return { error: 'Already revealed' };
  }

  meta.mayorRevealed = userId;
  meta.mayorVotePower = 3;
  await setRoomMeta(env, roomId, meta);

  const userInfo = await getUserInfo(env, userId);

  await logPublicEvent(env, roomId, 'mayor_reveal', {
    userId,
    userName: userInfo.userName,
    messageKey: 'town.mayor.revealed',
  });

  return {
    success: true,
    message: 'You revealed yourself as Mayor! Your vote now counts as 3.',
  };
}

/* =========================================================
   MAFIA_012: MEDIUM — Contact dead (discussion phase)
========================================================= */
export async function mafia_012(env, roomId, userId) {
  const room = await getRoom(env, roomId);
  if (!room || room.phase !== 'discussion') {
    return { error: 'Can only use during discussion phase' };
  }

  const player = await getPlayer(env, roomId, userId);
  if (!player || !player.is_alive || player.role !== 'mafia_012') {
    return { error: 'Unauthorized' };
  }

  if (await hasUsedAction(env, roomId, room.round, userId)) {
    return { error: 'Already used this round' };
  }

  const { results: recentKills } = await env.DB.prepare(
    `SELECT ra.target_id, rp.role, u.full_name
     FROM round_actions ra
     JOIN room_players rp ON rp.user_id = ra.target_id AND rp.room_id = ra.room_id
     JOIN users u ON u.id = ra.target_id
     WHERE ra.room_id = ?
     AND ra.action_type IN ('kill', 'vigilante_kill', 'sk_kill')
     AND ra.target_id IS NOT NULL
     ORDER BY ra.round_number DESC, ra.id DESC
     LIMIT 1`
  )
    .bind(roomId)
    .all();

  await recordAction(env, roomId, room.round, userId, null, 'medium_seance');

  if (recentKills.length === 0) {
    await logPrivateEvent(env, roomId, userId, 'action_result', {
      action: 'seance',
      outcome: 'no_spirits',
    });
    return { success: true, message: 'No spirits to contact.', spirit: null };
  }

  const deadPlayer = recentKills[0];
  const deadPlayerName = deadPlayer.full_name?.split(/\s+/)[0] || 'Unknown';

  await logPrivateEvent(env, roomId, userId, 'action_result', {
    action: 'seance',
    outcome: 'success',
    spiritName: deadPlayerName,
    spiritRole: deadPlayer.role,
  });

  return {
    success: true,
    spirit: { name: deadPlayerName, role: deadPlayer.role },
    message: `You contacted ${deadPlayerName}'s spirit. They were a ${deadPlayer.role}.`,
  };
}

/* =========================================================
   MAFIA_013: VETERAN — Alert self (action phase, 3 uses)
========================================================= */
export async function mafia_013(env, roomId, userId) {
  const room = await getRoom(env, roomId);
  if (!room || room.phase !== 'action') {
    return { error: 'Can only alert during action phase' };
  }

  const player = await getPlayer(env, roomId, userId);
  if (!player || !player.is_alive || player.role !== 'mafia_013') {
    return { error: 'Unauthorized' };
  }

  const meta = await getRoomMeta(env, roomId);
  meta.veteranAlerts = meta.veteranAlerts || {};
  const usedAlerts = meta.veteranAlerts[userId] || 0;

  if (usedAlerts >= 3) {
    return { error: 'No alerts remaining (max 3)' };
  }

  if (await hasUsedAction(env, roomId, room.round, userId)) {
    return { error: 'Already used this round' };
  }

  meta.veteranAlerts[userId] = usedAlerts + 1;
  meta.onAlert = meta.onAlert || [];
  if (!meta.onAlert.includes(userId)) {
    meta.onAlert.push(userId);
  }
  await setRoomMeta(env, roomId, meta);

  await recordAction(env, roomId, room.round, userId, null, 'veteran_alert');

  await logPrivateEvent(env, roomId, userId, 'action_result', {
    action: 'alert',
    outcome: 'success',
    alertsRemaining: 3 - (usedAlerts + 1),
  });

  return {
    success: true,
    message: `You are on alert! (${3 - usedAlerts - 1} alerts remaining)`,
    alertsRemaining: 3 - usedAlerts - 1,
  };
}

/* =========================================================
   MAFIA_014: SPY — Passive (auto-sees Mafia targets)
========================================================= */
export async function mafia_014() {
  return {
    success: true,
    message: 'Your ability is passive. You will automatically see Mafia targets after each night.',
    isPassive: true,
  };
}

/* =========================================================
   MAFIA_015: SERIAL KILLER — Independent kill
========================================================= */
export async function mafia_015(env, roomId, userId, targetId) {
  const room = await getRoom(env, roomId);
  if (!room || room.phase !== 'action') return { error: 'Invalid phase' };

  const player = await getPlayer(env, roomId, userId);
  if (!player || !player.is_alive || player.role !== 'mafia_015') {
    return { error: 'Unauthorized' };
  }

  if (!targetId) return { error: 'Target required' };
  if (await hasUsedAction(env, roomId, room.round, userId)) {
    return { error: 'Action already used' };
  }

  const target = await getPlayer(env, roomId, targetId);
  if (!target || !target.is_alive) return { error: 'Invalid target' };

  const meta = await getRoomMeta(env, roomId);

  // SK attacks the blocker when role-blocked
  if (meta.roleBlocked?.includes(userId)) {
    const { results: blockers } = await env.DB.prepare(
      `SELECT imposter_id FROM round_actions
       WHERE room_id = ? AND round_number = ? AND action_type = 'roleblock' AND target_id = ?`
    )
      .bind(roomId, room.round, userId)
      .all();

    if (blockers.length > 0) {
      await recordAction(env, roomId, room.round, userId, blockers[0].imposter_id, 'sk_retaliation');
      await logPrivateEvent(env, roomId, userId, 'action_result', {
        action: 'retaliation',
        outcome: 'success',
        messageKey: 'neutral.sk.retaliation',
      });
      return { success: true, message: "Someone tried to role-block you. They won't make that mistake again." };
    }
  }

  if (meta.protectedPlayer === targetId) {
    await recordAction(env, roomId, room.round, userId, targetId, 'sk_blocked');
    await logPrivateEvent(env, roomId, userId, 'action_result', {
      action: 'kill',
      outcome: 'blocked',
      messageKey: 'common.action.targetProtected',
    });
    return { success: true, message: 'Your target was protected!' };
  }

  if (meta.onAlert?.includes(targetId)) {
    await recordAction(env, roomId, room.round, targetId, userId, 'veteran_counter');
    await logPrivateEvent(env, roomId, userId, 'action_result', {
      action: 'kill',
      outcome: 'countered',
      messageKey: 'neutral.sk.killedByVeteran',
    });
    return { success: true, message: 'Your target was a Veteran on alert! You were killed!' };
  }

  await recordAction(env, roomId, room.round, userId, targetId, 'sk_kill');
  await logPrivateEvent(env, roomId, userId, 'action_result', {
    action: 'kill',
    outcome: 'pending',
    messageKey: 'neutral.sk.claimed',
  });

  return { success: true, message: 'You have claimed another victim.' };
}

/* =========================================================
   EXPORT ROLE ACTION MAP
========================================================= */
export const roleActionMap = {
  mafia_001,
  mafia_002,
  mafia_003,
  mafia_004,
  mafia_005,
  mafia_006,
  mafia_007,
  mafia_008,
  mafia_009,
  mafia_010,
  mafia_011,
  mafia_012,
  mafia_013,
  mafia_014,
  mafia_015,
};

/* =========================================================
   PHASE RESOLUTION — Process all night actions
========================================================= */
export async function resolveActionPhase(env, roomId) {
  const room = await getRoom(env, roomId);
  const meta = await getRoomMeta(env, roomId);

  // 1. Process all kills
  const { results: kills } = await env.DB.prepare(
    `SELECT target_id, action_type, imposter_id
     FROM round_actions
     WHERE room_id = ? AND round_number = ?
     AND action_type IN ('kill', 'vigilante_kill', 'sk_kill', 'sk_retaliation', 'veteran_counter')`
  )
    .bind(roomId, room.round)
    .all();

  const killedPlayers = [];
  const savedPlayers = [];

  for (const kill of kills) {
    if (!kill.target_id) continue;

    const targetInfo = await getUserInfo(env, kill.target_id);

    if (meta.protectedPlayer === kill.target_id) {
      savedPlayers.push(targetInfo);
      continue;
    }

    await env.DB.prepare(
      `UPDATE room_players SET is_alive = 0 WHERE room_id = ? AND user_id = ?`
    )
      .bind(roomId, kill.target_id)
      .run();

    killedPlayers.push({ ...targetInfo, causeType: kill.action_type });
  }

  // Log PUBLIC deaths
  for (const victim of killedPlayers) {
    let causeKey = 'night.death.unknown';
    if (['kill', 'sk_kill'].includes(victim.causeType)) {
      causeKey = 'night.death.murdered';
    } else if (victim.causeType === 'vigilante_kill') {
      causeKey = 'night.death.shot';
    } else if (victim.causeType === 'sk_retaliation') {
      causeKey = 'night.death.retaliation';
    } else if (victim.causeType === 'veteran_counter') {
      causeKey = 'night.death.veteranKill';
    }

    await logPublicEvent(env, roomId, 'night_kill', {
      targetId: victim.userId,
      targetName: victim.userName,
      causeKey,
      messageKey: 'night.kill',
    });
  }

  if (savedPlayers.length > 0) {
    await logPublicEvent(env, roomId, 'night_save', {
      count: savedPlayers.length,
      messageKey: 'night.save',
    });
  }

  // 2. Process Veteran alerts
  if (meta.onAlert && meta.onAlert.length > 0) {
    for (const veteranId of meta.onAlert) {
      const { results: visitors } = await env.DB.prepare(
        `SELECT imposter_id, action_type FROM round_actions
         WHERE room_id = ? AND round_number = ? AND target_id = ?`
      )
        .bind(roomId, room.round, veteranId)
        .all();

      for (const visitor of visitors) {
        if (!visitor.imposter_id) continue;
        const visitorInfo = await getUserInfo(env, visitor.imposter_id);

        await env.DB.prepare(
          `UPDATE room_players SET is_alive = 0 WHERE room_id = ? AND user_id = ?`
        )
          .bind(roomId, visitor.imposter_id)
          .run();

        await logPublicEvent(env, roomId, 'veteran_kill', {
          targetId: visitorInfo.userId,
          targetName: visitorInfo.userName,
          messageKey: 'night.veteranKill',
        });
      }
    }
  }

  // 3. Process guilty Vigilante
  if (meta.guiltyVigilante) {
    const guiltyInfo = await getUserInfo(env, meta.guiltyVigilante);

    await env.DB.prepare(
      `UPDATE room_players SET is_alive = 0 WHERE room_id = ? AND user_id = ?`
    )
      .bind(roomId, meta.guiltyVigilante)
      .run();

    await logPublicEvent(env, roomId, 'guilt_death', {
      targetId: guiltyInfo.userId,
      targetName: guiltyInfo.userName,
      messageKey: 'night.guiltDeath',
    });
  }

  // 4. Calculate Lookout results
  if (meta.lookoutTargets) {
    for (const lookout of meta.lookoutTargets) {
      if (lookout.round !== room.round) continue;

      const { results: visitors } = await env.DB.prepare(
        `SELECT imposter_id FROM round_actions
         WHERE room_id = ? AND round_number = ? AND target_id = ?`
      )
        .bind(roomId, room.round, lookout.watchingId)
        .all();

      meta.lookoutResults = meta.lookoutResults || {};
      meta.lookoutResults[lookout.lookoutId] = visitors.map((v) => v.imposter_id);

      if (visitors.length > 0) {
        const visitorNames = [];
        for (const v of visitors) {
          const vInfo = await getUserInfo(env, v.imposter_id);
          visitorNames.push(vInfo.userName);
        }

        await logPrivateEvent(env, roomId, lookout.lookoutId, 'lookout_result', {
          action: 'watch',
          outcome: 'success',
          visitors: visitorNames,
          messageKey: 'town.lookout.sawVisitors',
        });
      } else {
        await logPrivateEvent(env, roomId, lookout.lookoutId, 'lookout_result', {
          action: 'watch',
          outcome: 'empty',
          messageKey: 'town.lookout.noVisitors',
        });
      }
    }
  }

  // 5. Clear round-specific meta
  meta.protectedPlayer = null;
  meta.roleBlocked = [];
  meta.framedPlayers = [];
  meta.onAlert = [];
  meta.guiltyVigilante = null;
  meta.lookoutTargets = [];
  meta.silencedPlayers = (meta.silencedPlayers || []).filter(
    (s) => s.untilRound > room.round
  );

  await setRoomMeta(env, roomId, meta);
  return { success: true };
}

/* =========================================================
   HELPER FUNCTIONS
========================================================= */
export async function getSpyResults(env, roomId, round) {
  const { results: mafiaActions } = await env.DB.prepare(
    `SELECT ra.target_id, u.full_name as targetName
     FROM round_actions ra
     JOIN users u ON u.id = ra.target_id
     JOIN room_players rp ON rp.user_id = ra.imposter_id AND rp.room_id = ra.room_id
     WHERE ra.room_id = ?
     AND ra.round_number = ?
     AND rp.role IN ('mafia_001', 'mafia_002', 'mafia_003', 'mafia_004', 'mafia_005')`
  )
    .bind(roomId, round)
    .all();
  return mafiaActions;
}

export async function isPlayerSilenced(env, roomId, userId) {
  const room = await getRoom(env, roomId);
  const meta = await getRoomMeta(env, roomId);
  return (meta.silencedPlayers || []).some(
    (s) => s.userId === userId && s.untilRound >= room.round
  );
}

export async function getMayorVotePower(env, roomId, userId) {
  const meta = await getRoomMeta(env, roomId);
  if (meta.mayorRevealed === userId) {
    return meta.mayorVotePower || 3;
  }
  return 1;
}
