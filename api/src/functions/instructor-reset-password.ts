import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { usersTable, ensureTables } from '../lib/db';
import { getSessionUser, hashPassword } from '../lib/auth';
import type { User } from '../lib/types';

/** Generates a readable temp password: XXXX-XXXX (safe charset, no ambiguous chars) */
function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = (n: number) =>
    Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${rand(4)}-${rand(4)}`;
}

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();

    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') {
      return { status: 403, jsonBody: { error: 'Instructor access required' } };
    }

    let body: { email?: string };
    try {
      body = await req.json() as { email?: string };
    } catch {
      return { status: 400, jsonBody: { error: 'Invalid request body' } };
    }

    const email = body.email?.toLowerCase().trim();
    if (!email) {
      return { status: 400, jsonBody: { error: 'email is required' } };
    }

    let student: User;
    try {
      student = await usersTable().getEntity<User>('users', email);
    } catch {
      return { status: 404, jsonBody: { error: 'User not found' } };
    }

    if (student.role === 'instructor') {
      return { status: 400, jsonBody: { error: 'Cannot reset instructor passwords via this endpoint' } };
    }

    const tempPassword = generateTempPassword();
    const passwordHash = await hashPassword(tempPassword);

    await usersTable().upsertEntity({
      ...student,
      partitionKey: 'users',
      rowKey: email,
      passwordHash,
      mustChangePassword: true,
    }, 'Replace');

    return { status: 200, jsonBody: { tempPassword } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message ?? 'Internal server error' } };
  }
}

app.http('instructor-reset-password', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/reset-password',
  handler,
});
