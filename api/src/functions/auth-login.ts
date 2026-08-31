import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { usersTable, usernameIndexTable, ensureTables } from '../lib/db';
import { verifyPassword, createSession, sessionCookie } from '../lib/auth';
import type { User, UsernameIndex } from '../lib/types';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  await ensureTables();

  const body = await req.json() as { email?: string; password?: string };
  const { email: identifier, password } = body;

  if (!identifier || !password) {
    return { status: 400, jsonBody: { error: 'Email (or username) and password are required' } };
  }

  const normalized = identifier.toLowerCase().trim();
  let resolvedEmail = normalized;

  // If no '@', treat as username → resolve to email via UsernameIndex
  if (!normalized.includes('@')) {
    try {
      const index = await usernameIndexTable().getEntity<UsernameIndex>('usernames', normalized);
      resolvedEmail = index.email;
    } catch {
      return { status: 401, jsonBody: { error: 'Invalid username or password' } };
    }
  }

  let user: User;
  try {
    user = await usersTable().getEntity<User>('users', resolvedEmail);
  } catch {
    return { status: 401, jsonBody: { error: 'Invalid email or password' } };
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return { status: 401, jsonBody: { error: 'Invalid email or password' } };
  }

  const token = await createSession({
    email: user.rowKey,
    userId: user.userId,
    username: user.username,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    mustChangePassword: user.mustChangePassword ?? false,
  });

  return {
    status: 200,
    headers: { 'Set-Cookie': sessionCookie(token) },
    jsonBody: {
      email: user.rowKey,
      userId: user.userId,
      username: user.username,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      mustChangePassword: user.mustChangePassword ?? false,
    },
  };
}

app.http('auth-login', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'auth/login',
  handler,
});
