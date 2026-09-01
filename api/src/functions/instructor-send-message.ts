import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { liveMessagesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };
    const body = await req.json() as any;
    const { courseId, message, type } = body;
    const messageId = crypto.randomUUID();
    const sentAt = new Date().toISOString();
    const expireMs = type === 'live' ? 5 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + expireMs).toISOString();
    await liveMessagesTable().createEntity({
      partitionKey: courseId, rowKey: messageId,
      message, type, sentAt, expiresAt, sentBy: user.email,
    });
    return { status: 200, jsonBody: { messageId } };
  } catch (e: any) { return { status: 500, jsonBody: { error: e?.message } }; }
}
app.http('instructor-send-message', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/send-message', handler });
