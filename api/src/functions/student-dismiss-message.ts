import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { messageDismissalsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
    const body = await req.json() as any;
    await messageDismissalsTable().upsertEntity({
      partitionKey: user.email, rowKey: body.messageId, dismissedAt: new Date().toISOString(),
    }, 'Replace');
    return { status: 200, jsonBody: { success: true } };
  } catch (e: any) { return { status: 500, jsonBody: { error: e?.message } }; }
}
app.http('student-dismiss-message', { methods: ['POST'], authLevel: 'anonymous', route: 'student/dismiss-message', handler });
