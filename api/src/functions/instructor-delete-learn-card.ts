import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { learnCardsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };
    const body = await req.json() as any;
    await learnCardsTable().deleteEntity(body.courseId, body.cardId);
    return { status: 200, jsonBody: { success: true } };
  } catch (e: any) { return { status: 500, jsonBody: { error: e?.message } }; }
}
app.http('instructor-delete-learn-card', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/delete-learn-card', handler });
