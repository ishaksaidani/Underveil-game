import { SignJWT, jwtVerify } from 'jose';

// ─── Helpers ────────────────────────────────────────────────

function json(data, status = 200) {
  return Response.json(data, { status });
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' },
    key,
    256
  );
  const hex = (b) =>
    [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `150000.${hex(salt)}.${hex(bits)}`;
}

async function verifyPassword(password, hash) {
  const [iterations, saltHex, hashHex] = hash.split('.');
  const salt = new Uint8Array(
    saltHex.match(/.{2}/g).map((b) => parseInt(b, 16))
  );
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: parseInt(iterations),
      hash: 'SHA-256',
    },
    key,
    256
  );
  const hex = (b) =>
    [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  return hex(bits) === hashHex;
}

async function createAccessToken(userId, secret) {
  return await new SignJWT({ userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('15m')
    .setIssuedAt()
    .sign(new TextEncoder().encode(secret));
}

async function createRefreshToken(userId, secret) {
  return await new SignJWT({ userId, type: 'refresh' })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('7d')
    .setIssuedAt()
    .sign(new TextEncoder().encode(secret));
}

function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

async function hashOTP(otp) {
  const encoded = new TextEncoder().encode(otp);
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  return [...new Uint8Array(hashBuffer)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// ─── Register ───────────────────────────────────────────────

export async function register(request, env) {
  try {
    const { email, password, fullName, username, age, country } =
      await request.json();

    if (!email || !password || !username) {
      return json(
        { error: 'Email, password, and username are required', code: 'MISSING_FIELDS' },
        400
      );
    }

    if (password.length < 6) {
      return json(
        { error: 'Password must be at least 6 characters', code: 'WEAK_PASSWORD' },
        400
      );
    }

    // Check existing user
    const existing = await env.DB.prepare(
      `SELECT id FROM users WHERE email = ? OR username = ?`
    )
      .bind(email.toLowerCase(), username.toLowerCase())
      .first();

    if (existing) {
      // Check which field conflicts
      const emailExists = await env.DB.prepare(
        `SELECT id FROM users WHERE email = ?`
      )
        .bind(email.toLowerCase())
        .first();

      if (emailExists) {
        return json({ error: 'Email already registered', code: 'USER_EXISTS' }, 409);
      }
      return json({ error: 'Username already taken', code: 'USERNAME_TAKEN' }, 409);
    }

    const passwordHash = await hashPassword(password);

    await env.DB.prepare(
      `INSERT INTO users (email, password_hash, full_name, username, age, country, provider, is_verified)
       VALUES (?, ?, ?, ?, ?, ?, 'local', 0)`
    )
      .bind(
        email.toLowerCase(),
        passwordHash,
        fullName || username,
        username.toLowerCase(),
        age || null,
        country || null
      )
      .run();

    // Generate OTP for email verification
    const otp = generateOTP();
    const otpHash = await hashOTP(otp);
    const expiresAt = Math.floor(Date.now() / 1000) + 600; // 10 minutes

    await env.DB.prepare(
      `INSERT INTO email_otps (email, otp, expires_at, purpose) VALUES (?, ?, ?, 'verification')`
    )
      .bind(email.toLowerCase(), otpHash, expiresAt)
      .run();

    // In production, send OTP via email using Gmail API
    // For dev, log it
    console.log(`[DEV] OTP for ${email}: ${otp}`);

    return json({
      success: true,
      message: 'Registration successful. Please verify your email.',
      requiresVerification: true,
    });
  } catch (err) {
    console.error('REGISTER ERROR:', err);
    return json({ error: 'Registration failed', code: 'SERVER_ERROR' }, 500);
  }
}

// ─── Verify OTP ─────────────────────────────────────────────

export async function verifyOtp(request, env) {
  try {
    const { email, otp } = await request.json();

    if (!email || !otp) {
      return json({ error: 'Email and OTP required', code: 'MISSING_FIELDS' }, 400);
    }

    const otpHash = await hashOTP(otp);
    const now = Math.floor(Date.now() / 1000);

    const stored = await env.DB.prepare(
      `SELECT id FROM email_otps WHERE email = ? AND otp = ? AND expires_at > ? AND purpose = 'verification'`
    )
      .bind(email.toLowerCase(), otpHash, now)
      .first();

    if (!stored) {
      return json({ error: 'Invalid or expired OTP', code: 'OTP_INVALID' }, 400);
    }

    // Mark user as verified
    await env.DB.prepare(`UPDATE users SET is_verified = 1 WHERE email = ?`)
      .bind(email.toLowerCase())
      .run();

    // Clean up used OTPs
    await env.DB.prepare(`DELETE FROM email_otps WHERE email = ?`)
      .bind(email.toLowerCase())
      .run();

    return json({ success: true, message: 'Email verified successfully' });
  } catch (err) {
    console.error('VERIFY OTP ERROR:', err);
    return json({ error: 'Verification failed', code: 'SERVER_ERROR' }, 500);
  }
}

// ─── Login ──────────────────────────────────────────────────

export async function login(request, env) {
  try {
    const { email, password } = await request.json();

    if (!email || !password) {
      return json({ error: 'Email and password required', code: 'MISSING_FIELDS' }, 400);
    }

    const user = await env.DB.prepare(
      `SELECT id, email, password_hash, full_name, username, avatar, age, country, provider, is_verified
       FROM users WHERE email = ?`
    )
      .bind(email.toLowerCase())
      .first();

    if (!user || !user.password_hash) {
      return json({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' }, 401);
    }

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      return json({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' }, 401);
    }

    if (!user.is_verified) {
      return json(
        { error: 'Please verify your email first', code: 'EMAIL_NOT_VERIFIED' },
        403
      );
    }

    const accessToken = await createAccessToken(user.id, env.JWT_SECRET);
    const refreshToken = await createRefreshToken(user.id, env.JWT_SECRET);

    const response = json({
      success: true,
      token: accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        username: user.username,
        avatar: user.avatar,
        age: user.age,
        country: user.country,
      },
    });

    // Set refresh token as HTTP-only cookie
    response.headers.set(
      'Set-Cookie',
      `refreshToken=${refreshToken}; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=${7 * 24 * 60 * 60}`
    );

    return response;
  } catch (err) {
    console.error('LOGIN ERROR:', err);
    return json({ error: 'Login failed', code: 'SERVER_ERROR' }, 500);
  }
}

// ─── Google Auth ────────────────────────────────────────────

export async function googleAuth(request, env) {
  try {
    const { credential } = await request.json();

    if (!credential) {
      return json({ error: 'Google credential required' }, 400);
    }

    // Verify Google JWT
    const JWKS = await fetch('https://www.googleapis.com/oauth2/v3/certs').then(
      (r) => r.json()
    );

    let payload;
    try {
      const { createRemoteJWKSet } = await import('jose');
      const jwks = createRemoteJWKSet(
        new URL('https://www.googleapis.com/oauth2/v3/certs')
      );
      const { payload: p } = await jwtVerify(credential, jwks, {
        issuer: 'https://accounts.google.com',
        audience: env.GOOGLE_CLIENT_ID,
      });
      payload = p;
    } catch {
      return json({ error: 'Invalid Google token' }, 401);
    }

    const { email, name, picture, sub: googleId } = payload;

    // Check if user exists
    let user = await env.DB.prepare(`SELECT * FROM users WHERE email = ?`)
      .bind(email.toLowerCase())
      .first();

    if (!user) {
      // Create new user
      const username = email.split('@')[0] + '_' + Math.floor(Math.random() * 1000);
      await env.DB.prepare(
        `INSERT INTO users (email, full_name, username, avatar, google_id, provider, is_verified)
         VALUES (?, ?, ?, ?, ?, 'google', 1)`
      )
        .bind(email.toLowerCase(), name, username, picture, googleId)
        .run();

      user = await env.DB.prepare(`SELECT * FROM users WHERE email = ?`)
        .bind(email.toLowerCase())
        .first();
    } else if (!user.google_id) {
      // Link Google account
      await env.DB.prepare(
        `UPDATE users SET google_id = ?, avatar = COALESCE(avatar, ?), is_verified = 1 WHERE id = ?`
      )
        .bind(googleId, picture, user.id)
        .run();
    }

    const accessToken = await createAccessToken(user.id, env.JWT_SECRET);
    const refreshToken = await createRefreshToken(user.id, env.JWT_SECRET);

    const response = json({
      success: true,
      token: accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        username: user.username,
        avatar: user.avatar || picture,
      },
    });

    response.headers.set(
      'Set-Cookie',
      `refreshToken=${refreshToken}; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=${7 * 24 * 60 * 60}`
    );

    return response;
  } catch (err) {
    console.error('GOOGLE AUTH ERROR:', err);
    return json({ error: 'Google auth failed' }, 500);
  }
}

// ─── Me (Get Profile) ──────────────────────────────────────

export async function me(request, env) {
  const userId = await requireAuthFromRequest(request, env);
  if (!userId) return json({ error: 'Unauthorized', code: 'UNAUTHORIZED' }, 401);

  const user = await env.DB.prepare(
    `SELECT u.id, u.email, u.full_name, u.username, u.avatar, u.age, u.country, u.provider, u.is_verified, u.created_at,
            s.total_score, s.coins, s.games_played, s.wins, s.losses, s.total_xp
     FROM users u
     LEFT JOIN user_stats s ON s.user_id = u.id
     WHERE u.id = ?`
  )
    .bind(userId)
    .first();

  if (!user) return json({ error: 'User not found', code: 'NOT_FOUND' }, 404);

  // Get cosmetics
  const cosmetics = await env.DB.prepare(
    `SELECT * FROM user_cosmetics WHERE user_id = ?`
  )
    .bind(userId)
    .first();

  return json({
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      username: user.username,
      avatar: user.avatar,
      age: user.age,
      country: user.country,
      provider: user.provider,
      isVerified: user.is_verified,
      createdAt: user.created_at,
      stats: {
        totalScore: user.total_score || 0,
        coins: user.coins || 0,
        gamesPlayed: user.games_played || 0,
        wins: user.wins || 0,
        losses: user.losses || 0,
        totalXp: user.total_xp || 0,
      },
      cosmetics: cosmetics || null,
    },
  });
}

// ─── Refresh Token ──────────────────────────────────────────

export async function refresh(request, env) {
  try {
    const cookie = request.headers.get('Cookie') || '';
    const match = cookie.match(/refreshToken=([^;]+)/);

    if (!match) {
      return json({ error: 'No refresh token', code: 'SESSION_EXPIRED' }, 401);
    }

    const { payload } = await jwtVerify(
      match[1],
      new TextEncoder().encode(env.JWT_SECRET)
    );

    if (payload.type !== 'refresh') {
      return json({ error: 'Invalid token type', code: 'UNAUTHORIZED' }, 401);
    }

    const user = await env.DB.prepare(
      `SELECT id, email, full_name, username, avatar FROM users WHERE id = ?`
    )
      .bind(payload.userId)
      .first();

    if (!user) {
      return json({ error: 'User not found', code: 'NOT_FOUND' }, 404);
    }

    const accessToken = await createAccessToken(user.id, env.JWT_SECRET);

    return json({
      success: true,
      token: accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        username: user.username,
        avatar: user.avatar,
      },
    });
  } catch (err) {
    console.error('REFRESH ERROR:', err);
    return json({ error: 'Session expired', code: 'SESSION_EXPIRED' }, 401);
  }
}

// ─── Logout ─────────────────────────────────────────────────

export async function logout() {
  const response = json({ success: true });
  response.headers.set(
    'Set-Cookie',
    'refreshToken=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0'
  );
  return response;
}

// ─── Get Public Profile ─────────────────────────────────────

export async function getPublicProfile(request, env) {
  const url = new URL(request.url);
  const userId = url.pathname.split('/')[2];

  const user = await env.DB.prepare(
    `SELECT u.id, u.full_name, u.username, u.avatar, u.country, u.created_at,
            s.total_score, s.coins, s.games_played, s.wins, s.losses, s.total_xp
     FROM users u
     LEFT JOIN user_stats s ON s.user_id = u.id
     WHERE u.id = ?`
  )
    .bind(userId)
    .first();

  if (!user) return json({ error: 'User not found' }, 404);

  const cosmetics = await env.DB.prepare(
    `SELECT * FROM user_cosmetics WHERE user_id = ?`
  )
    .bind(userId)
    .first();

  return json({
    user: {
      id: user.id,
      fullName: user.full_name,
      username: user.username,
      avatar: user.avatar,
      country: user.country,
      createdAt: user.created_at,
      stats: {
        gamesPlayed: user.games_played || 0,
        wins: user.wins || 0,
        losses: user.losses || 0,
        totalXp: user.total_xp || 0,
      },
      cosmetics: cosmetics || null,
    },
  });
}

// ─── Update Profile ─────────────────────────────────────────

export async function updateProfile(request, env) {
  const userId = await requireAuthFromRequest(request, env);
  if (!userId) return json({ error: 'Unauthorized' }, 401);

  const { fullName, avatar, age, country } = await request.json();

  const sets = [];
  const values = [];

  if (fullName !== undefined) {
    sets.push('full_name = ?');
    values.push(fullName);
  }
  if (avatar !== undefined) {
    sets.push('avatar = ?');
    values.push(avatar);
  }
  if (age !== undefined) {
    sets.push('age = ?');
    values.push(age);
  }
  if (country !== undefined) {
    sets.push('country = ?');
    values.push(country);
  }

  if (sets.length === 0) {
    return json({ error: 'No fields to update' }, 400);
  }

  values.push(userId);

  await env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`)
    .bind(...values)
    .run();

  return json({ success: true });
}

// ─── Auth Middleware ─────────────────────────────────────────

async function requireAuthFromRequest(request, env) {
  const auth = request.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return null;

  try {
    const token = auth.slice(7);
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(env.JWT_SECRET)
    );
    return payload.userId;
  } catch {
    return null;
  }
}
