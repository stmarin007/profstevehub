import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { learnCardsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };
    const body = await req.json() as any;
    const { courseId, title, content, imageUrl, tag, published } = body;
    const cardId = body.cardId || crypto.randomUUID();
    await learnCardsTable().upsertEntity({
      partitionKey: courseId, rowKey: cardId,
      title, content: content ?? '', imageUrl: imageUrl ?? null,
      tag: tag ?? 'concept', published: published ?? false,
      createdAt: new Date().toISOString(),
    }, 'Replace');
    return { status: 200, jsonBody: { cardId } };
  } catch (e: any) { return { status: 500, jsonBody: { error: e?.message } }; }
}
app.http('instructor-save-learn-card', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/save-learn-card', handler });
