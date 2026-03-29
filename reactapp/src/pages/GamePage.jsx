import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useSound } from '../context/SoundContext';
import { gameAPI } from '../services/api';
import LobbyScreen from '../components/game/LobbyScreen';
import RoleReveal from '../components/game/RoleReveal';
import GameHeader from '../components/game/GameHeader';
import PlayerCard from '../components/game/PlayerCard';
import ChatSystem from '../components/game/ChatSystem';
import GameEventPanel from '../components/game/GameEventPanel';
import AbilityButton from '../components/game/AbilityButton';
import GameEndScreen from '../components/game/GameEndScreen';

export default function GamePage() {
  const { roomId } = useParams();
  const { user } = useAuth();
  const { t, lang } = useLanguage();
  const { play } = useSound();
  const navigate = useNavigate();

  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedTarget, setSelectedTarget] = useState(null);
  const [actionUsed, setActionUsed] = useState(false);
  const [hasVoted, setHasVoted] = useState(false);
  const prevPhaseRef = useRef(null);

  const fetchState = useCallback(async () => {
    try {
      const data = await gameAPI.getState(roomId, lang);
      setState(data);

      // Play sound on phase change
      if (prevPhaseRef.current && prevPhaseRef.current !== data.phase) {
        play('phase_change');
        if (data.phase === 'action') play('night');
        if (data.phase === 'voting') play('vote');
        if (data.phase === 'results') play('results');
      }
      prevPhaseRef.current = data.phase;

      // Reset action/vote state on new round or phase
      if (data.phase === 'action') setActionUsed(false);
      if (data.phase === 'voting') setHasVoted(false);

      setError('');
    } catch (err) {
      if (err.status === 404) {
        setError('Room not found');
      }
    } finally {
      setLoading(false);
    }
  }, [roomId, lang, play]);

  useEffect(() => {
    fetchState();
    const interval = setInterval(fetchState, 2000);
    return () => clearInterval(interval);
  }, [fetchState]);

  const handleVote = async (targetId) => {
    try {
      await gameAPI.vote(roomId, targetId);
      setHasVoted(true);
      setSelectedTarget(null);
      play('vote_cast');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAction = async (targetId) => {
    try {
      const result = await gameAPI.action(roomId, targetId);
      setActionUsed(true);
      setSelectedTarget(null);
      play('ability_use');
      return result;
    } catch (err) {
      setError(err.message);
      return { error: err.message };
    }
  };

  const handleLeave = async () => {
    try {
      await gameAPI.leaveRoom(roomId);
      navigate('/');
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-dark-bg">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary-500" />
      </div>
    );
  }

  if (error === 'Room not found' || !state) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-dark-bg">
        <i className="fa-solid fa-triangle-exclamation text-4xl text-yellow-500 mb-4" />
        <p className="text-gray-400 mb-4">{error || 'Room not found'}</p>
        <button onClick={() => navigate('/')} className="btn-primary">
          {t('common.back')}
        </button>
      </div>
    );
  }

  // ─── Lobby View ─────────────────────────────────────────
  if (state.status === 'waiting') {
    return (
      <LobbyScreen
        state={state}
        onStart={() => gameAPI.startGame(roomId).then(fetchState)}
        onLeave={handleLeave}
        userId={user?.id}
      />
    );
  }

  // ─── Game Over ──────────────────────────────────────────
  if (state.status === 'finished' || state.phase === 'finished') {
    return <GameEndScreen state={state} onLeave={() => navigate('/')} userId={user?.id} />;
  }

  // ─── Role Reveal ────────────────────────────────────────
  if (state.phase === 'role_reveal') {
    return (
      <div className="min-h-screen bg-dark-bg">
        <GameHeader state={state} />
        <RoleReveal roleId={state.myRole} />
      </div>
    );
  }

  // ─── Active Game View ───────────────────────────────────
  const alivePlayers = state.players.filter((p) => p.isAlive);
  const deadPlayers = state.players.filter((p) => !p.isAlive);
  const myPlayer = state.players.find((p) => p.isMe);
  const isAlive = myPlayer?.isAlive;

  return (
    <div className="min-h-screen bg-dark-bg flex flex-col">
      {/* Game Header */}
      <GameHeader state={state} />

      {/* Error Banner */}
      {error && error !== 'Room not found' && (
        <div className="mx-4 mt-2 p-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError('')}>
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col lg:flex-row gap-4 p-4 max-w-7xl mx-auto w-full">
        {/* Left Panel: Players */}
        <div className="lg:w-72 space-y-3">
          <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wider">
            {t('game.alive')} ({alivePlayers.length})
          </h3>
          <div className="space-y-2">
            {alivePlayers.map((player) => (
              <PlayerCard
                key={player.userId}
                player={player}
                isSelected={selectedTarget === player.userId}
                onSelect={
                  isAlive &&
                  !player.isMe &&
                  (state.phase === 'voting' || state.phase === 'action')
                    ? () => setSelectedTarget(player.userId)
                    : undefined
                }
                showRole={player.isMe || state.phase === 'finished'}
                phase={state.phase}
              />
            ))}
          </div>

          {deadPlayers.length > 0 && (
            <>
              <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wider mt-4">
                {t('game.dead')} ({deadPlayers.length})
              </h3>
              <div className="space-y-2 opacity-60">
                {deadPlayers.map((player) => (
                  <PlayerCard
                    key={player.userId}
                    player={player}
                    showRole={true}
                    phase={state.phase}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        {/* Center: Events + Actions */}
        <div className="flex-1 flex flex-col gap-4">
          {/* Action Area */}
          {isAlive && state.phase === 'voting' && !hasVoted && (
            <div className="card">
              <h3 className="text-lg font-semibold mb-3">{t('voting.title')}</h3>
              <div className="flex gap-3">
                <button
                  onClick={() => handleVote(selectedTarget)}
                  disabled={!selectedTarget}
                  className="btn-primary flex-1"
                >
                  {selectedTarget
                    ? `${t('voting.voted')}: ${alivePlayers.find((p) => p.userId === selectedTarget)?.name}`
                    : t('action.selectTarget')}
                </button>
                <button
                  onClick={() => handleVote(-1)}
                  className="btn-ghost"
                >
                  {t('voting.skip')}
                </button>
              </div>
            </div>
          )}

          {isAlive && state.phase === 'action' && !actionUsed && (
            <AbilityButton
              roleId={state.myRole}
              selectedTarget={selectedTarget}
              targetName={
                alivePlayers.find((p) => p.userId === selectedTarget)?.name
              }
              onAction={handleAction}
            />
          )}

          {/* Events Panel */}
          <GameEventPanel events={state.events} />
        </div>

        {/* Right: Chat */}
        <div className="lg:w-80">
          <ChatSystem
            roomId={roomId}
            phase={state.phase}
            isAlive={isAlive}
          />
        </div>
      </div>
    </div>
  );
}
