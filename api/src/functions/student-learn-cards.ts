import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { learnCardsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
    const courseId = req.query.get('courseId') ?? '';
    const cards: any[] = [];
    for await (const e of learnCardsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      if ((e as any).published === true) {
        cards.push({
          cardId: e.rowKey, courseId: e.partitionKey,
          title: (e as any).title, content: (e as any).content,
          imageUrl: (e as any).imageUrl ?? null, tag: (e as any).tag ?? 'concept',
          createdAt: (e as any).createdAt,
        });
      }
    }
    return { status: 200, jsonBody: { cards } };
  } catch (e: any) { return { status: 500, jsonBody: { error: e?.message } }; }
}
app.http('student-learn-cards', { methods: ['GET'], authLevel: 'anonymous', route: 'student/cards', handler });
