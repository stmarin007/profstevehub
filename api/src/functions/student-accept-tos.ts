import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { usersTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
    const now = new Date().toISOString();
    await usersTable().updateEntity({ partitionKey: 'users', rowKey: user.email, tosAcceptedAt: now }, 'Merge');
    return { status: 200, jsonBody: { success: true } };
  } catch (e: any) { return { status: 500, jsonBody: { error: e?.message } }; }
}
app.http('student-accept-tos', { methods: ['POST'], authLevel: 'anonymous', route: 'student/accept-tos', handler });
