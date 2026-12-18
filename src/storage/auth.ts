export interface LocalUser {
  id: string;
  username: string;
  displayName: string;
  salt: string;
  passwordHash: string;
  createdAt: number;
}

export interface AuthSession {
  mode: 'guest' | 'user';
  userId?: string;
  username?: string;
  displayName: string;
}

const USERS_KEY = 'qingzhang_users_v1';
const SESSION_KEY = 'qingzhang_session_v1';
const LEGACY_GUEST_DB = 'qingzhang-ledger-db';

export function getDbNameForSession(session: AuthSession): string {
  if (session.mode === 'user' && session.userId) {
    return `qingzhang-ledger-user-${session.userId}`;
  }
  return LEGACY_GUEST_DB;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function randomSalt(): string {
  const buf = new Uint8Array(16);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(`qingzhang:${salt}`),
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
}

export function loadLocalUsers(): LocalUser[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalUser[]) : [];
  } catch {
    return [];
  }
}

function saveLocalUsers(users: LocalUser[]): void {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

export function loadSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (parsed.mode === 'guest') {
      return { mode: 'guest', displayName: '游客' };
    }
    if (parsed.mode === 'user' && parsed.userId && parsed.username) {
      // Confirm user still exists locally
      const exists = loadLocalUsers().some((u) => u.id === parsed.userId);
      if (!exists) return null;
      return {
        mode: 'user',
        userId: parsed.userId,
        username: parsed.username,
        displayName: parsed.displayName || parsed.username,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession | null): void {
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
  } else {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }
}

export function enterGuestMode(): AuthSession {
  const session: AuthSession = { mode: 'guest', displayName: '游客' };
  saveSession(session);
  return session;
}

export async function registerLocalUser(
  usernameRaw: string,
  password: string,
  displayNameRaw?: string,
): Promise<{ user: LocalUser; session: AuthSession }> {
  const username = usernameRaw.trim();
  if (username.length < 2 || username.length > 20) {
    throw new Error('用户名需为 2–20 个字符');
  }
  if (!/^[a-zA-Z0-9_\u4e00-\u9fa5.-]+$/.test(username)) {
    throw new Error('用户名仅支持中英文、数字、下划线或点');
  }
  if (password.length < 4 || password.length > 64) {
    throw new Error('密码长度需为 4–64 位');
  }

  const users = loadLocalUsers();
  if (users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
    throw new Error('该用户名已存在，请直接登录或更换用户名');
  }

  const salt = randomSalt();
  const passwordHash = await hashPassword(password, salt);
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `usr-${crypto.randomUUID()}`
      : `usr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const user: LocalUser = {
    id,
    username,
    displayName: displayNameRaw?.trim() || username,
    salt,
    passwordHash,
    createdAt: Date.now(),
  };

  saveLocalUsers([...users, user]);
  const session: AuthSession = {
    mode: 'user',
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
  };
  saveSession(session);
  return { user, session };
}

export async function loginLocalUser(usernameRaw: string, password: string): Promise<AuthSession> {
  const username = usernameRaw.trim();
  if (!username || !password) {
    throw new Error('请输入用户名和密码');
  }
  const users = loadLocalUsers();
  const found = users.find((u) => u.username.toLowerCase() === username.toLowerCase());
  if (!found) {
    throw new Error('未找到该账号，请先注册（账号仅保存在当前设备）');
  }
  const hash = await hashPassword(password, found.salt);
  if (hash !== found.passwordHash) {
    throw new Error('密码错误，请重试');
  }
  const session: AuthSession = {
    mode: 'user',
    userId: found.id,
    username: found.username,
    displayName: found.displayName,
  };
  saveSession(session);
  return session;
}

export async function changeLocalPassword(
  userId: string,
  oldPassword: string,
  newPassword: string,
): Promise<void> {
  if (newPassword.length < 4 || newPassword.length > 64) {
    throw new Error('新密码长度需为 4–64 位');
  }
  const users = loadLocalUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx < 0) throw new Error('账号不存在');
  const user = users[idx];
  const oldHash = await hashPassword(oldPassword, user.salt);
  if (oldHash !== user.passwordHash) {
    throw new Error('当前密码不正确');
  }
  const nextSalt = randomSalt();
  const nextHash = await hashPassword(newPassword, nextSalt);
  users[idx] = { ...user, salt: nextSalt, passwordHash: nextHash };
  saveLocalUsers(users);
}

export function logoutSession(): void {
  saveSession(null);
}
