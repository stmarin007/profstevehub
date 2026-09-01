import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { liveMessagesTable, messageDismissalsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
    const courseId = req.query.get('courseId') ?? '';
    const now = new Date().toISOString();

    const dismissed = new Set<string>();
    for await (const d of messageDismissalsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${user.email}'` } })) {
      dismissed.add(d.rowKey as string);
    }

    const messages: any[] = [];
    for await (const m of liveMessagesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      const expiresAt = (m as any).expiresAt as string;
      if (expiresAt && expiresAt < now) continue;
      if (dismissed.has(m.rowKey as string)) continue;
      messages.push({
        messageId: m.rowKey, message: (m as any).message,
        type: (m as any).type, sentAt: (m as any).sentAt, expiresAt,
      });
    }
    return { status: 200, jsonBody: { messages } };
  } catch (e: any) { return { status: 500, jsonBody: { error: e?.message } }; }
}
app.http('student-messages', { methods: ['GET'], authLevel: 'anonymous', route: 'student/messages', handler });
