import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { userHeartbeatsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
    const body = await req.json() as any;
    const courseId = body.courseId ?? 'unknown';
    await userHeartbeatsTable().upsertEntity({
      partitionKey: courseId, rowKey: user.email, lastSeen: new Date().toISOString(),
    }, 'Replace');
    return { status: 200, jsonBody: { ok: true } };
  } catch (e: any) { return { status: 500, jsonBody: { error: e?.message } }; }
}
app.http('student-heartbeat', { methods: ['POST'], authLevel: 'anonymous', route: 'student/heartbeat', handler });
