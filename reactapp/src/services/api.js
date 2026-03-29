const API_BASE = '';

let accessToken = localStorage.getItem('token');
let refreshPromise = null;

function setToken(token) {
  accessToken = token;
  if (token) {
    localStorage.setItem('token', token);
  } else {
    localStorage.removeItem('token');
  }
}

function getToken() {
  return accessToken;
}

async function refreshToken() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = fetch(`${API_BASE}/refresh`, {
    method: 'POST',
    credentials: 'include',
  })
    .then(async (res) => {
      if (!res.ok) throw new Error('Refresh failed');
      const data = await res.json();
      setToken(data.token);
      return data.token;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

async function request(path, options = {}) {
  const { body, method = 'GET', skipAuth = false, ...rest } = options;

  const headers = {
    'Content-Type': 'application/json',
    ...rest.headers,
  };

  if (!skipAuth && accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  const config = {
    method,
    headers,
    credentials: 'include',
    ...rest,
  };

  if (body) {
    config.body = JSON.stringify(body);
  }

  let res = await fetch(`${API_BASE}${path}`, config);

  // Auto-refresh on 401
  if (res.status === 401 && !skipAuth && !path.includes('/refresh')) {
    try {
      await refreshToken();
      headers['Authorization'] = `Bearer ${accessToken}`;
      res = await fetch(`${API_BASE}${path}`, { ...config, headers });
    } catch {
      setToken(null);
      window.location.href = '/login';
      throw new Error('Session expired');
    }
  }

  const data = await res.json();

  if (!res.ok) {
    const error = new Error(data.error || 'Request failed');
    error.code = data.code;
    error.status = res.status;
    throw error;
  }

  return data;
}

// ─── Auth API ───────────────────────────────────────────────

export const authAPI = {
  register: (data) => request('/register', { method: 'POST', body: data, skipAuth: true }),
  login: (data) => request('/login', { method: 'POST', body: data, skipAuth: true }),
  verifyOtp: (data) => request('/verify-otp', { method: 'POST', body: data, skipAuth: true }),
  googleAuth: (credential) => request('/auth/google', { method: 'POST', body: { credential }, skipAuth: true }),
  me: () => request('/me'),
  refresh: () => refreshToken(),
  logout: () => request('/logout', { method: 'POST' }),
  updateProfile: (data) => request('/profile', { method: 'PUT', body: data }),
};

// ─── Game API ───────────────────────────────────────────────

export const gameAPI = {
  listRooms: () => request('/api/rooms'),
  createRoom: (data) => request('/api/rooms/create', { method: 'POST', body: data }),
  joinRoom: (roomId) => request(`/api/rooms/${roomId}/join`, { method: 'POST' }),
  leaveRoom: (roomId) => request(`/api/rooms/${roomId}/leave`, { method: 'POST' }),
  startGame: (roomId) => request(`/api/rooms/${roomId}/start`, { method: 'POST' }),
  getState: (roomId, lang = 'en') => request(`/api/rooms/${roomId}/state?lang=${lang}`),
  vote: (roomId, targetId) => request(`/api/rooms/${roomId}/vote`, { method: 'POST', body: { targetId } }),
  action: (roomId, targetId) => request(`/api/rooms/${roomId}/action`, { method: 'POST', body: { targetId } }),
  getChat: (roomId, markRead = false) => request(`/api/rooms/${roomId}/chat?markRead=${markRead ? '1' : '0'}`),
  postChat: (roomId, message) => request(`/api/rooms/${roomId}/chat`, { method: 'POST', body: { message } }),
  getLogs: (roomId) => request(`/api/rooms/${roomId}/logs`),
};

// ─── Store API ──────────────────────────────────────────────

export const storeAPI = {
  getItems: (category) => request(`/api/store/items${category ? `?category=${category}` : ''}`),
  getInventory: () => request('/api/store/inventory'),
  buyItem: (itemId) => request('/api/store/buy', { method: 'POST', body: { itemId } }),
  equipItem: (itemId, slot) => request('/api/store/equip', { method: 'POST', body: { itemId, slot } }),
  getMarket: () => request('/api/store/market'),
  listOnMarket: (inventoryId, price) => request('/api/store/market/list', { method: 'POST', body: { inventoryId, price } }),
  buyFromMarket: (listingId) => request('/api/store/market/buy', { method: 'POST', body: { listingId } }),
};

// ─── Dev API ────────────────────────────────────────────────

export const devAPI = {
  skipPhase: (roomId) => request(`/api/dev/rooms/${roomId}/skip-phase`, { method: 'POST' }),
  setPhase: (roomId, phase) => request(`/api/dev/rooms/${roomId}/set-phase`, { method: 'POST', body: { phase } }),
  freeze: (roomId, extraSeconds = 0) => request(`/api/dev/rooms/${roomId}/freeze`, { method: 'POST', body: { extraSeconds } }),
  reset: (roomId) => request(`/api/dev/rooms/${roomId}/reset`, { method: 'POST' }),
  getStatus: (roomId) => request(`/api/dev/rooms/${roomId}/status`),
  getTimings: () => request('/api/dev/timings'),
};

export { setToken, getToken };
export default request;
