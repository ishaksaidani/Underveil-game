PRAGMA foreign_keys = OFF;

DROP TABLE IF EXISTS multiplayer_results;
DROP TABLE IF EXISTS multiplayer_sessions;
DROP TABLE IF EXISTS round_actions;
DROP TABLE IF EXISTS game_rounds;
DROP TABLE IF EXISTS votes;
DROP TABLE IF EXISTS room_chat;
DROP TABLE IF EXISTS room_logs;
DROP TABLE IF EXISTS room_players;
DROP TABLE IF EXISTS rooms;
DROP TABLE IF EXISTS email_otps;
DROP TABLE IF EXISTS user_stats;
DROP TABLE IF EXISTS market_listings;
DROP TABLE IF EXISTS store_transactions;
DROP TABLE IF EXISTS user_cosmetics;
DROP TABLE IF EXISTS user_inventory;
DROP TABLE IF EXISTS store_items;
DROP TABLE IF EXISTS bot_actions;
DROP TABLE IF EXISTS users;

PRAGMA foreign_keys = ON;

-- =========================
-- USERS
-- =========================

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  full_name TEXT,
  username TEXT NOT NULL UNIQUE,
  avatar TEXT,
  age INTEGER,
  country TEXT,
  google_id TEXT,
  provider TEXT NOT NULL DEFAULT 'local' CHECK(provider IN ('local','google')),
  is_verified INTEGER DEFAULT 0,
  is_bot INTEGER DEFAULT 0,
  verification_token TEXT,
  verification_expiry INTEGER,
  reset_token TEXT UNIQUE,
  reset_token_expiry INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_users_email ON users(email);

-- =========================
-- EMAIL OTPs
-- =========================

CREATE TABLE email_otps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  otp TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  purpose TEXT NOT NULL DEFAULT 'verification' CHECK(purpose IN ('verification','reset')),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_email_otps_email ON email_otps(email);

-- =========================
-- USER STATS
-- =========================

CREATE TABLE user_stats (
  user_id INTEGER PRIMARY KEY,
  total_score INTEGER DEFAULT 0,
  coins INTEGER DEFAULT 0,
  games_played INTEGER DEFAULT 0,
  wins INTEGER DEFAULT 0,
  losses INTEGER DEFAULT 0,
  total_xp INTEGER DEFAULT 0,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Auto-create user_stats when a new user is created
CREATE TRIGGER create_user_stats AFTER INSERT ON users
BEGIN
  INSERT INTO user_stats (user_id) VALUES (NEW.id);
END;

-- =========================
-- ROOMS
-- =========================

CREATE TABLE rooms (
  id TEXT PRIMARY KEY,
  leader_id INTEGER NOT NULL,
  name TEXT NOT NULL DEFAULT 'Untitled Room',
  theme TEXT NOT NULL DEFAULT 'mafia',

  status TEXT DEFAULT 'waiting'
    CHECK(status IN ('waiting','playing','finished')),

  round INTEGER DEFAULT 0,

  meta TEXT DEFAULT '{}',
  pending_winner TEXT,

  phase TEXT DEFAULT 'waiting'
    CHECK(phase IN (
      'waiting',
      'role_reveal',
      'discussion',
      'action',
      'voting',
      'results',
      'finished'
    )),

  phase_started_at DATETIME,

  winner_team TEXT
    CHECK(winner_team IN ('imposters','civilians','neutral')),

  max_players INTEGER DEFAULT 20,
  is_private INTEGER DEFAULT 0,
  allow_bots INTEGER DEFAULT 0,

  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (leader_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_rooms_status ON rooms(status);
CREATE INDEX idx_rooms_phase ON rooms(phase);

-- =========================
-- ROOM PLAYERS
-- =========================

CREATE TABLE room_players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL,
  user_id INTEGER NOT NULL,

  role TEXT NOT NULL DEFAULT 'pending',
  is_alive INTEGER DEFAULT 1,

  last_read_message_id INTEGER DEFAULT 0,

  joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,

  UNIQUE(room_id, user_id),

  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_room_players_room ON room_players(room_id);
CREATE INDEX idx_room_players_alive ON room_players(room_id, is_alive);

-- =========================
-- ROOM LOGS
-- =========================

CREATE TABLE room_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL,
  user_id TEXT,
  event_type TEXT NOT NULL,
  event_data TEXT,
  phase TEXT,
  round_number INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_room_logs_room ON room_logs(room_id);

-- =========================
-- ROOM CHAT
-- =========================

CREATE TABLE room_chat (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  message TEXT NOT NULL,
  message_type TEXT DEFAULT 'chat',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_room_chat_room ON room_chat(room_id);

-- =========================
-- VOTES
-- =========================

CREATE TABLE votes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL,
  voter_id INTEGER NOT NULL,
  target_id INTEGER NOT NULL,
  round_number INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

  UNIQUE(room_id, voter_id, round_number),

  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  FOREIGN KEY (voter_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (target_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_votes_room_round ON votes(room_id, round_number);

-- =========================
-- ROUND ACTIONS
-- =========================

CREATE TABLE round_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL,
  round_number INTEGER NOT NULL,
  imposter_id INTEGER NOT NULL,
  target_id INTEGER,
  action_type TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

  UNIQUE(room_id, round_number, imposter_id),

  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  FOREIGN KEY (imposter_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_round_actions_room_round
  ON round_actions(room_id, round_number);

-- =========================
-- GAME ROUNDS
-- =========================

CREATE TABLE game_rounds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL,
  round_number INTEGER NOT NULL,

  phase TEXT NOT NULL
    CHECK(phase IN (
      'role_reveal',
      'discussion',
      'action',
      'voting',
      'results'
    )),

  discussion_started_at DATETIME,
  action_started_at DATETIME,
  voting_started_at DATETIME,
  results_started_at DATETIME,

  killed_user_id INTEGER,
  eliminated_user_id INTEGER,

  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  ended_at DATETIME,

  UNIQUE(room_id, round_number),

  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  FOREIGN KEY (killed_user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (eliminated_user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_game_rounds_room ON game_rounds(room_id);

-- =========================
-- BOT ACTIONS
-- =========================

CREATE TABLE bot_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL,
  bot_id INTEGER NOT NULL,
  phase TEXT NOT NULL,
  action_type TEXT NOT NULL,
  payload TEXT DEFAULT '{}',
  execute_at INTEGER NOT NULL,
  executed INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  FOREIGN KEY (bot_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_bot_actions_execute ON bot_actions(execute_at, executed);

-- =========================
-- MULTIPLAYER SESSIONS
-- =========================

CREATE TABLE multiplayer_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL,
  winner_team TEXT
    CHECK(winner_team IN ('imposters','civilians','neutral')),
  ended_at DATETIME DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
);

-- =========================
-- MULTIPLAYER RESULTS
-- =========================

CREATE TABLE multiplayer_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  role TEXT NOT NULL,
  did_win INTEGER NOT NULL,
  coins_earned INTEGER DEFAULT 0,
  xp_earned INTEGER DEFAULT 0,

  FOREIGN KEY (session_id) REFERENCES multiplayer_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_multiplayer_results_session
  ON multiplayer_results(session_id);

-- =========================
-- STORE ITEMS
-- =========================

CREATE TABLE store_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_code TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT,
  name_fr TEXT,
  description_en TEXT,
  description_ar TEXT,
  description_fr TEXT,
  price_coins INTEGER NOT NULL DEFAULT 0,
  rarity TEXT DEFAULT 'common',
  icon_url TEXT,
  preview_url TEXT,
  color_value TEXT,
  is_tradeable INTEGER DEFAULT 1,
  is_active INTEGER DEFAULT 1,
  stock INTEGER,
  sold_count INTEGER DEFAULT 0,
  max_per_user INTEGER DEFAULT 1,
  season TEXT
);

-- =========================
-- USER INVENTORY
-- =========================

CREATE TABLE user_inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  item_id INTEGER NOT NULL,
  equipped INTEGER DEFAULT 0,
  obtained_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  obtained_via TEXT,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(item_id) REFERENCES store_items(id)
);

-- =========================
-- STORE TRANSACTIONS
-- =========================

CREATE TABLE store_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  item_id INTEGER NOT NULL,
  transaction_type TEXT NOT NULL,
  coins_amount INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(item_id) REFERENCES store_items(id)
);

-- =========================
-- USER COSMETICS
-- =========================

CREATE TABLE user_cosmetics (
  user_id INTEGER PRIMARY KEY,
  equipped_badge INTEGER,
  equipped_frame INTEGER,
  equipped_background INTEGER,
  equipped_title INTEGER,
  equipped_name_color INTEGER,
  equipped_avatar_decoration INTEGER,
  equipped_effect INTEGER,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id)
);

-- =========================
-- MARKET LISTINGS
-- =========================

CREATE TABLE market_listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  seller_id INTEGER NOT NULL,
  buyer_id INTEGER,
  item_id INTEGER NOT NULL,
  price_coins INTEGER NOT NULL,
  status TEXT DEFAULT 'active',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  sold_at DATETIME,
  FOREIGN KEY(seller_id) REFERENCES users(id),
  FOREIGN KEY(buyer_id) REFERENCES users(id),
  FOREIGN KEY(item_id) REFERENCES store_items(id)
);
