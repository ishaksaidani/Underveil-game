# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Architecture Overview

This is a multiplayer social deduction game (Mafia/Werewolf style) with a Cloudflare Worker backend and React SPA frontend.

**Stack:**
- **Backend:** Cloudflare Worker (ES modules) + D1 (SQLite) + KV
- **Frontend:** React 19 + Vite + TailwindCSS + React Router
- **Testing:** Vitest with `@cloudflare/vitest-pool-workers`

**Project Structure:**
- `/worker` - Cloudflare Worker backend (entry: `index.js`)
- `/reactapp` - React SPA frontend (entry: `index.html`, built to `dist/`)
- `/reactapp/dist` - Served by Worker via `wrangler.jsonc` site config

## Development Commands

**Frontend (reactapp/):**
```bash
npm run dev       # Vite dev server (port 5173)
npm run build     # Build to dist/
npm run lint      # ESLint
npm run preview   # Preview production build
```

**Backend (worker/):**
```bash
npm run dev       # wrangler dev (port 8787)
npm run deploy    # wrangler deploy
npm test          # vitest (no tests currently implemented)
```

## Database Schema (D1 SQLite)

Full schema in `worker/db/schema.sql`. Key tables:

**Core Tables:**
- `users` - id, email, password_hash (PBKDF2), full_name, username, avatar, age, country, google_id, provider, is_verified, is_bot, created_at
- `user_stats` - user_id, total_score, coins, games_played, wins, losses, total_xp (auto-created via trigger)
- `email_otps` - email, otp (hashed), expires_at (Unix timestamp), purpose ('verification'|'reset')

**Game Tables:**
- `rooms` - id (UUID), leader_id, name, theme, status ('waiting'|'playing'|'finished'), round, phase, phase_started_at, meta (JSON), winner_team, max_players, is_private, allow_bots
- `room_players` - room_id, user_id, role, is_alive, last_read_message_id, joined_at
- `room_logs` - room_id, user_id (NULL=public), event_type, event_data (JSON), phase, round_number, created_at
- `room_chat` - room_id, user_id, message, message_type, created_at
- `votes` - room_id, voter_id, target_id, round_number (unique per voter per round)
- `round_actions` - room_id, round_number, imposter_id (actor), target_id (nullable), action_type
- `game_rounds` - room_id, round_number, phase timestamps, killed_user_id, eliminated_user_id
- `bot_actions` - room_id, bot_id, phase, action_type, payload (JSON), execute_at (Unix timestamp for Cron draining)

**Store Tables:**
- `store_items` - item_code, category, name_en/ar/fr, description_en/ar/fr, price_coins, rarity, icon_url, is_tradeable, stock, max_per_user
- `user_inventory` - user_id, item_id, equipped, obtained_via
- `user_cosmetics` - user_id + equipped slots: badge, frame, background, title, name_color, avatar_decoration, effect
- `market_listings` - seller_id, buyer_id, item_id, price_coins, status ('active'|'sold'|'cancelled')
- `store_transactions` - user_id, item_id, transaction_type, coins_amount

**Multiplayer History:**
- `multiplayer_sessions` - room_id, winner_team, ended_at
- `multiplayer_results` - session_id, user_id, role, did_win, coins_earned, xp_earned

## Key Architecture Patterns

### Game Phase Engine
The game runs on a phase cycle managed by `phaseEngine()` in `game/phases.js`:

```
role_reveal → discussion → action → voting → results → (next round)
```

Phases advance based on timers (configured in `game/timings.js`). The Worker uses a Cron trigger (`* * * * *`) that calls `scheduled()` in `index.js` to tick the engine for all active rooms.

### Role System
Roles are organized by **theme** (`mafia`, `werewolf`, `chrono`):

- Role data: `roles/{theme}.json` (name, description, faction, rarity)
- Role logic: `roles/{theme}.logic.js` (ability handlers, night resolution)
- Role config: `game/state.js` (`mafiaRoleConfig`, `werewolfRoleConfig`, etc.)

Each role ability function follows this signature:
```javascript
export async function roleId(env, roomId, userId, targetId, extra) { ... }
```

Action resolution happens in `resolveActionPhase()` within each theme's logic file.

### Bot AI System
Bots are stored as real users (`is_bot = 1` in users table) and use the same APIs as humans:

- **Bot identities:** `bots/manager.js` - 60 bots with Arabic/French/English names and personalities (`aggressive`, `passive`, `analytical`, `random`)
- **Bot decisions:** `bots/brain.js` - strategic voting, target selection based on personality
- **Action scheduling:** Bots schedule actions in `bot_actions` table; Cron trigger executes via `drainBotActions()`

Bot personalities affect timing and strategy:
- `aggressive` - votes early, attacks immediately
- `passive` - waits, rarely initiates
- `analytical` - follows winning votes, mid-phase timing
- `random` - unpredictable

### i18n System (Dual)

**Backend (Function-based):**
```javascript
// i18n/en.js, i18n/ar.js, i18n/fr.js
'event.key': ({ playerName, isSelf }) =>
  isSelf ? 'You were targeted.' : `${playerName} was targeted.`
```
Logs store `messageKey` + `event_data`; frontend renders based on user's language with `isSelf` detection.

**Frontend (JSON-based):**
```javascript
// reactapp/src/locales/{en,ar,fr}.json
"auth.loginTitle": "Login",
"game.waiting.title": "Waiting to Start"
```
Accessed via `useLanguage()` context: `t('auth.loginTitle')` with `{{var}}` interpolation.

### Authentication Flow
- **Local:** Email/password with PBKDF2 hashing (150k iterations)
- **Google:** OAuth via `@react-oauth/google` → `jose` verification in Worker
- **Tokens:** JWT access token (15 min) + HTTP-only refresh cookie (7 days)
- **OTP:** 6-digit codes via Gmail API for email verification and password reset

### Database Key Tables

**Game tables:** `rooms`, `room_players`, `game_rounds`, `round_actions`, `votes`, `room_logs`, `room_chat`

**Meta fields:** JSON `meta` columns store dynamic state (e.g., `silencedPlayers`, `protectedPlayer`, `botSheriffChecked`)

**Store tables:** `store_items`, `user_inventory`, `user_cosmetics`, `market_listings`, `store_transactions`

### Win Conditions
Checked after eliminations and night kills in `game/state.js`:
- Civilians win when all imposters eliminated
- Imposters win when they reach majority
- Neutral wins based on role-specific conditions

### Dev Controls
When `DEV_MODE='true'`, additional endpoints available at `/api/dev/`:
- `POST /api/dev/rooms/:id/skip-phase` - Advance phase immediately
- `POST /api/dev/rooms/:id/set-phase` - Set specific phase
- `POST /api/dev/rooms/:id/reset` - Reset room to lobby state
- `GET /api/dev/rooms/:id/status` - Debug room state

## Frontend Architecture (React)

### Context Providers (Hierarchy)
```
GoogleOAuthProvider
└── LanguageProvider
    └── ThemeProvider
        └── AuthProvider
            └── GameProvider (only in /game route)
                └── SoundProvider
```

**AuthContext** (`context/AuthContext.jsx`):
- Manages JWT access token, user state
- Auto-refreshes token on app load via `/refresh` endpoint
- Methods: `login()`, `register()`, `loginWithGoogle()`, `setAge()`, `updateProfile()`, `logout()`

**GameContext** (`context/GameContext.jsx`):
- Manages game room state, chat, logs, polling
- Adaptive polling rates: voting (800ms), role_reveal/action (1500ms), discussion/results (2000ms), waiting (4000ms)
- Methods: `createRoom()`, `joinRoom()`, `leaveRoom()`, `startGame()`, `vote()`, `sendMessage()`, `action()`, `fetchState()`
- Persisted roomId in localStorage (`imposter_room`)

**LanguageContext** (`context/LanguageContext.jsx`):
- Language state: `en`, `ar`, `fr`
- Sets `document.documentElement.dir` to `rtl` for Arabic
- `t(path, vars)` function with dot-notation and `{{var}}` interpolation

**SoundContext** (`context/SoundContext.jsx`):
- Web Audio API based sound manager
- Methods: `play()`, `playClick()`, `playPhaseChange()`, `playTimerWarning()`, etc.
- Tracks phase changes, new rounds, game events, chat messages for audio feedback

### API Communication (`services/api.js`)

**Base URL:**
- Dev: `http://localhost:8787`
- Prod: Same origin (Worker serves both API and SPA)

**Key Features:**
- Auto-injects `?lang=` parameter on every request
- Auto-refreshes token on 401 responses
- `ApiError` class with `code`, `message`, `status` fields
- `apiRequest(endpoint, options)` with `{ silent: true }` option

**Error Codes (Backend → Frontend):**
- `USER_EXISTS`, `USERNAME_TAKEN`, `EMAIL_NOT_VERIFIED`
- `OTP_EXPIRED`, `OTP_INVALID`, `INVALID_CREDENTIALS`
- `UNAUTHORIZED`, `SESSION_EXPIRED`, `NOT_FOUND`

### Game Event System (`utils/gameEventTranslator.js`)

Backend log rows are pre-translated by the Worker's i18n system. The translator normalizes:
```javascript
// Backend sends:
{ id, event_type, phase, round, isPrivate, messageKey,
  text: { en, ar, fr, current }, raw: { ...event_data } }

// Frontend receives via translator:
{ id, type, message, created_at, phase, round, isPrivate, raw }
```

Used by `GameEventPanel` component to render event history.

### Component Structure

**Pages** (`pages/`):
- `Home.jsx` - Landing with public rooms list
- `Game.jsx` - Main game UI (lobby, role reveal, gameplay, end screen)
- `Profile.jsx` - User profile with stats and equipped cosmetics
- `Store.jsx` - Item shop and marketplace
- `Login.jsx`, `Register.jsx`, `ForgotPassword.jsx`, `ResetPassword.jsx` - Auth flows
- `Settings.jsx` - User settings, language switcher
- `AdminDashboard.jsx` - Admin panel

**Game Components** (`components/game/`):
- `LobbyScreen.jsx` - Room creation/joining UI
- `RoleReveal.jsx` - Full-screen role assignment display
- `GameEventPanel.jsx` - Scrolling event log
- `PlayerCard.jsx` - Player display with vote/ability buttons
- `ChatSystem.jsx` - Floating chat with unread badge
- `AbilityButton.jsx` - Role ability activation
- `GameHeader.jsx` - Phase, timer, room info
- `DeathNotification.jsx` - Death reveal modal
- `GameEndScreen.jsx` - Win/loss with rewards
- `DevPanel.jsx` - Dev controls (only when `DEV_MODE='true'`)

**Cosmetics** (`components/cosmetics/`):
- `BadgeRenderer.jsx`, `FrameRenderer.jsx`, `BackgroundRenderer.jsx`
- `TitleRenderer.jsx`, `NameColorRenderer.jsx`, `EffectRenderer.jsx`
- Applied to PlayerCard and Profile based on `user_cosmetics` table

### Routing (`App.jsx`)

**Public Routes:** `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/how-to-play`, `/profile/:id`

**Protected Routes (ProtectedRoute component):** `/game`, `/profile`, `/settings`, `/store`

**Admin Route:** `/admin/*` (uses admin authentication)

## Important Implementation Details

**Rate Limiting:** Uses KV with per-route limits defined in `index.js` (`RATE_LIMITS`). Keys: `rl:{pathname}:{ip}`

**Phase Timing:** Times are in seconds. Dev mode uses shorter timers (10-30s vs 45-60s production). See `game/timings.js`.

**Vote Resolution:** `tryEarlyVoteResolve()` in `game/voting.js` - requires majority (>50%) for immediate elimination, or plurality at timeout with minimum voters (25% of alive or 2, whichever is higher).

**Strike System:** Non-voters accumulate strikes; 3 strikes = auto-elimination.

**Godfather Innocence:** In `mafia.logic.js`, `MAFIA_ROLES` intentionally excludes `mafia_001` so Sheriff sees him as innocent.

**Bot Vote Timing:** Bots vote at randomized points (20-70% of voting window) based on hash of their userId to prevent clustering.

**Action Conflicts:** Night actions resolve in order: roleblocks → protections → kills. Protected targets survive; Veteran on alert kills visitors.

**Schema:** Full schema in `worker/db/schema.sql`. Key migrations in `worker/db/migration-*.sql`.

**Room Meta JSON Structure:**
```javascript
{
  silencedPlayers: [{ userId, untilRound }],
  protectedPlayer: userId,
  onAlert: { [userId]: boolean },
  veteranAlerts: { [userId]: count },
  framedPlayers: [userId],
  sheriffResults: { [userId]: [{ targetId, result, round }] },
  mayorRevealed: userId,
  mayorVotePower: number,
  voteStrikes: { [userId]: count },
  botSheriffChecked: { [botId]: [userId] },
  timeLockActive: roundNumber
}
```

## File Relationships

- `index.js` exports `{ fetch, scheduled }` - handles HTTP and Cron
- `game/routes.js` - `handleImposter()` is main router for `/api/rooms/*` and `/api/dev/*`
- `auth/handlers.js` - all auth logic re-exported via `auth/routes.js`
- `middleware/auth.js` - `requireAuth()` extracts JWT from Bearer token
- `static.js` - `serveStatic()` serves React SPA from `__STATIC_CONTENT` KV
- `config.js` - shared constants (themes, phase order, rate limits)

## Environment Variables

Required in `worker/.dev.vars` or Cloudflare dashboard:
- `JWT_SECRET` (min 32 chars)
- `ADMIN_SECRET` (for admin panel access)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (OAuth)
- `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` (email sending)
- `DEV_MODE` (set to `'true'` for dev controls)
- `ALLOWED_ORIGINS` (comma-separated CORS origins)
