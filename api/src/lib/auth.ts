import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { sessionsTable } from './db';
import type { Session, PublicUser } from './types';
import type { HttpRequest } from '@azure/functions';

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function generateToken(): string {
  return uuidv4();
}

/** Generates a course enrollment code like CYBR-AB12-CD34 */
export function generateEnrollmentCode(prefix: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = (n: number) => Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${prefix}-${rand(4)}-${rand(4)}`;
}

export async function createSession(user: PublicUser): Promise<string> {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(); // 30 days

  const session: Session = {
    partitionKey: 'sessions',
    rowKey: token,
    email: user.email,
    userId: user.userId,
    username: user.username,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    expiresAt,
    mustChangePassword: user.mustChangePassword ?? false,
  };

  await sessionsTable().createEntity(session);
  return token;
}

export async function getSessionUser(req: HttpRequest): Promise<PublicUser | null> {
  const cookieHeader = req.headers.get('cookie') ?? '';
  const match = cookieHeader.match(/session=([^;]+)/);
  if (!match) return null;

  const token = match[1];
  try {
    const session = await sessionsTable().getEntity<Session>('sessions', token);
    if (new Date(session.expiresAt) < new Date()) {
      await sessionsTable().deleteEntity('sessions', token).catch(() => {});
      return null;
    }
    return {
      email: session.email,
      userId: session.userId,
      username: session.username,
      firstName: session.firstName,
      lastName: session.lastName,
      role: session.role as 'student' | 'instructor',
      mustChangePassword: session.mustChangePassword ?? false,
    };
  } catch {
    return null;
  }
}

const COOKIE_BASE = 'HttpOnly; Secure; SameSite=Strict; Path=/';

export function sessionCookie(token: string): string {
  return `session=${token}; ${COOKIE_BASE}; Max-Age=${30 * 24 * 60 * 60}`;
}

export function clearSessionCookie(): string {
  return `session=; ${COOKIE_BASE}; Max-Age=0`;
}
