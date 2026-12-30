import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import type Database from 'better-sqlite3';

export const ALL_ROLES = [
  'super_admin',
  'admin',
  'facility_manager',
  'site_manager',
  'supervisor',
  'engineer',
  'technician',
  'vendor',
  'auditor',
  'safety_officer',
  'viewer',
] as const;

export type AppRole = (typeof ALL_ROLES)[number];

export interface AuthUser {
  id: number;
  username: string;
  name: string;
  role: string;
  org_id: number;
  site_id: number | null;
  department_id: number | null;
  email: string | null;
  phone: string | null;
  entrepreneur_code: string | null;
  org_name?: string;
  org_code?: string;
  org_plan?: string;
  enabled_modules?: string[];
}

export interface AuthedRequest extends Request {
  authUser?: AuthUser;
  sessionTokenHash?: string;
}

const SCRYPT_KEYLEN = 64;
const SESSION_TTL_HOURS = 24;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored || typeof password !== 'string') return false;
  if (stored.startsWith('scrypt$')) {
    const parts = stored.split('$');
    if (parts.length !== 3) return false;
    const [, salt, hexHash] = parts;
    if (!salt || !hexHash) return false;
    try {
      const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
      const expected = Buffer.from(hexHash, 'hex');
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }
  // Legacy plaintext compatibility strictly for upgrading pre-migration rows on login
  const a = Buffer.from(password, 'utf8');
  const b = Buffer.from(stored, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateQrToken(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

export function createSession(db: Database.Database, user: { id: number; org_id: number; role: string }): {
  token: string;
  expiresAt: string;
} {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 3600 * 1000).toISOString();
  db.prepare(
    `INSERT INTO sessions (token_hash, user_id, org_id, role, expires_at) VALUES (?, ?, ?, ?, ?)`
  ).run(tokenHash, user.id, user.org_id, user.role, expiresAt);
  return { token: rawToken, expiresAt };
}

export function revokeSession(db: Database.Database, tokenHash: string): void {
  db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
}

export function safeJsonParse<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string') return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function safeExternalUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function csvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function positiveInt(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

export function nonNegativeNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

export function logAudit(
  db: Database.Database,
  user: AuthUser | undefined,
  action: string,
  entityType: string,
  entityId: string | number | null | undefined,
  details?: unknown,
  explicitOrgId?: number | null
): void {
  try {
    db.prepare(
      `INSERT INTO audit_logs (org_id, user_id, username, action, entity_type, entity_id, details)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      explicitOrgId ?? user?.org_id ?? null,
      user?.id ?? null,
      user?.username ?? 'system',
      action,
      entityType,
      entityId !== null && entityId !== undefined ? String(entityId) : null,
      details !== undefined ? (typeof details === 'string' ? details : JSON.stringify(details)) : null
    );
  } catch {
    // Non-fatal audit error
  }
}

export function sanitizeUser(row: Record<string, unknown>): AuthUser {
  const enabledModules = safeJsonParse<string[]>(
    row.enabled_modules,
    ['dashboard', 'assets', 'maintenance', 'checklists', 'operations', 'commercial', 'safety', 'reports', 'ai', 'admin']
  );
  return {
    id: Number(row.id),
    username: String(row.username || ''),
    name: String(row.name || row.username || ''),
    role: String(row.role || 'viewer'),
    org_id: Number(row.org_id || 1),
    site_id: row.site_id !== null && row.site_id !== undefined ? Number(row.site_id) : null,
    department_id: row.department_id !== null && row.department_id !== undefined ? Number(row.department_id) : null,
    email: row.email ? String(row.email) : null,
    phone: row.phone ? String(row.phone) : null,
    entrepreneur_code: row.entrepreneur_code ? String(row.entrepreneur_code) : null,
    org_name: row.org_name ? String(row.org_name) : undefined,
    org_code: row.org_code ? String(row.org_code) : undefined,
    org_plan: row.org_plan ? String(row.org_plan) : undefined,
    enabled_modules: enabledModules,
  };
}

export function createAuthMiddleware(db: Database.Database) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const tokenHash = hashToken(token);
    const session = db
      .prepare(
        `SELECT s.token_hash, s.user_id, s.org_id, s.role, s.expires_at,
                u.id, u.username, u.name, u.role as user_role, u.org_id as user_org_id,
                u.site_id, u.department_id, u.email, u.phone, u.entrepreneur_code, u.status,
                o.name as org_name, o.code as org_code, o.plan as org_plan, o.enabled_modules
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN organizations o ON o.id = u.org_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash) as Record<string, unknown> | undefined;

    if (!session) {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }
    if (new Date(String(session.expires_at)).getTime() < Date.now()) {
      db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
      return res.status(401).json({ error: 'Session expired. Please log in again.' });
    }
    if (session.status && session.status !== 'active') {
      return res.status(403).json({ error: 'User account is disabled' });
    }

    req.authUser = sanitizeUser({
      ...session,
      role: session.user_role,
      org_id: session.user_org_id,
    });
    req.sessionTokenHash = tokenHash;
    next();
  };
}

export function requireRoles(...allowed: AppRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const user = req.authUser;
    if (!user) return res.status(401).json({ error: 'Authentication required' });
    if (user.role === 'super_admin') return next();
    if (!allowed.includes(user.role as AppRole)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action' });
    }
    next();
  };
}

export function resolveScopedOrgId(req: AuthedRequest, candidate?: unknown): number {
  const user = req.authUser;
  if (!user) return 1;
  if (user.role === 'super_admin') {
    const raw = candidate ?? req.query?.org_id ?? (req.body as Record<string, unknown> | undefined)?.org_id;
    const parsed = positiveInt(raw);
    if (parsed) return parsed;
  }
  return user.org_id;
}

export function hasOrgAccess(req: AuthedRequest, recordOrgId: number | null | undefined): boolean {
  const user = req.authUser;
  if (!user) return false;
  if (user.role === 'super_admin') return true;
  return Number(recordOrgId) === Number(user.org_id);
}

export const ADMIN_ROLES: AppRole[] = ['super_admin', 'admin'];
export const MANAGER_ROLES: AppRole[] = ['super_admin', 'admin', 'facility_manager', 'site_manager', 'supervisor'];
export const ENGINEER_ROLES: AppRole[] = ['super_admin', 'admin', 'facility_manager', 'site_manager', 'supervisor', 'engineer', 'technician'];
export const SAFETY_ROLES: AppRole[] = ['super_admin', 'admin', 'facility_manager', 'site_manager', 'supervisor', 'safety_officer', 'engineer', 'technician'];
