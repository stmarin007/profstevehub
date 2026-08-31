import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { usersTable, sessionsTable, ensureTables } from '../lib/db';
import { getSessionUser, verifyPassword, hashPassword } from '../lib/auth';
import type { User } from '../lib/types';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();

    const sessionUser = await getSessionUser(req);
    if (!sessionUser) {
      return { status: 401, jsonBody: { error: 'Not authenticated' } };
    }

    let body: { currentPassword?: string; newPassword?: string };
    try {
      body = await req.json() as { currentPassword?: string; newPassword?: string };
    } catch {
      return { status: 400, jsonBody: { error: 'Invalid request body' } };
    }

    const { currentPassword, newPassword } = body;
    if (!currentPassword || !newPassword) {
      return { status: 400, jsonBody: { error: 'currentPassword and newPassword are required' } };
    }
    if (newPassword.length < 8) {
      return { status: 400, jsonBody: { error: 'New password must be at least 8 characters' } };
    }

    // Fetch the user to verify current password
    let user: User;
    try {
      user = await usersTable().getEntity<User>('users', sessionUser.email);
    } catch {
      return { status: 404, jsonBody: { error: 'User not found' } };
    }

    const valid = await verifyPassword(currentPassword, user.passwordHash);
    if (!valid) {
      return { status: 401, jsonBody: { error: 'Current password is incorrect' } };
    }

    const passwordHash = await hashPassword(newPassword);

    // Update user: new hash + clear mustChangePassword
    await usersTable().upsertEntity({
      ...user,
      partitionKey: 'users',
      rowKey: sessionUser.email,
      passwordHash,
      mustChangePassword: false,
    }, 'Replace');

    // Clear mustChangePassword on the current session so auth/me reflects the change immediately
    const cookieHeader = req.headers.get('cookie') ?? '';
    const match = cookieHeader.match(/session=([^;]+)/);
    if (match) {
      try {
        const token = match[1];
        await sessionsTable().updateEntity({
          partitionKey: 'sessions',
          rowKey: token,
          mustChangePassword: false,
        }, 'Merge');
      } catch { /* non-fatal — session will naturally expire */ }
    }

    return { status: 200, jsonBody: { ok: true } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message ?? 'Internal server error' } };
  }
}

app.http('student-change-password', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'auth/change-password',
  handler,
});
