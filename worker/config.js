// Shared configuration constants

export const THEMES = ['mafia', 'chrono', 'space', 'fantasy'];

export const PHASE_ORDER = [
  'role_reveal',
  'discussion',
  'action',
  'voting',
  'results',
];

export const RATE_LIMITS = {
  '/register': { max: 5, window: 300 },
  '/login': { max: 10, window: 300 },
  '/verify-otp': { max: 5, window: 300 },
  '/api/rooms/create': { max: 5, window: 60 },
  '/api/rooms': { max: 30, window: 60 },
  'default': { max: 60, window: 60 },
};

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS_LIMIT = 20;
export const DEFAULT_MAX_PLAYERS = 8;

export const REWARDS = {
  WIN_BASE: 10,
  LOSE_BASE: 4,
  WIN_ROUND_BONUS: 2,
  LOSE_ROUND_BONUS: 1,
  XP_WIN: 50,
  XP_LOSE: 20,
  XP_ROUND_BONUS: 5,
};
