/**
 * ONE-TIME instructor account setup endpoint.
 * Call this ONCE to create Prof. Steve Marin's instructor account.
 * After one instructor account exists, this endpoint returns 403.
 *
 * POST /api/auth/setup
 * Body: { secret, firstName, lastName, username, email, password }
 * The secret must match the SETUP_SECRET env var (defaults to SESSION_SECRET).
 */
import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { v4 as uuidv4 } from 'uuid';
import { usersTable, usernameIndexTable, ensureTables } from '../lib/db';
import { hashPassword, createSession, sessionCookie } from '../lib/auth';
import type { User, UsernameIndex } from '../lib/types';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  await ensureTables();

  const body = await req.json() as {
    secret?: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    email?: string;
    password?: string;
  };

  const { secret, firstName, lastName, username, email, password } = body;

  // Verify setup secret
  const expected = process.env.SETUP_SECRET ?? process.env.SESSION_SECRET;
  if (!secret || secret !== expected) {
    return { status: 403, jsonBody: { error: 'Invalid setup secret' } };
  }

  if (!firstName || !lastName || !username || !email || !password) {
    return { status: 400, jsonBody: { error: 'All fields are required' } };
  }

  // Check if any instructor already exists
  const client = usersTable();
  for await (const entity of client.listEntities({ queryOptions: { filter: "role eq 'instructor'" } })) {
    return { status: 403, jsonBody: { error: 'Instructor account already exists. Setup can only run once.' } };
  }

  const normalizedEmail    = email.toLowerCase().trim();
  const normalizedUsername = username.toLowerCase().trim();
  const passwordHash       = await hashPassword(password);
  const userId             = uuidv4();

  const newUser: User = {
    partitionKey: 'users',
    rowKey: normalizedEmail,
    userId,
    username: normalizedUsername,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    passwordHash,
    role: 'instructor',
    createdAt: new Date().toISOString(),
  };
  await usersTable().createEntity(newUser);

  const usernameIndex: UsernameIndex = {
    partitionKey: 'usernames',
    rowKey: normalizedUsername,
    email: normalizedEmail,
  };
  await usernameIndexTable().createEntity(usernameIndex);

  const publicUser = {
    email: normalizedEmail,
    userId,
    username: normalizedUsername,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    role: 'instructor' as const,
  };

  const token = await createSession(publicUser);

  return {
    status: 201,
    headers: { 'Set-Cookie': sessionCookie(token) },
    jsonBody: { message: 'Instructor account created successfully', ...publicUser },
  };
}

app.http('auth-setup', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'auth/setup',
  handler,
});
