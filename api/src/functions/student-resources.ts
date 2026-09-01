import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { resourcesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
    const courseId = req.query.get('courseId') ?? '';
    const resources: any[] = [];
    for await (const e of resourcesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      if ((e as any).published === true) {
        resources.push({
          resourceId: e.rowKey, courseId: e.partitionKey,
          title: (e as any).title, description: (e as any).description,
          type: (e as any).type, url: (e as any).url ?? null,
          content: (e as any).content ?? null, category: (e as any).category ?? 'General',
          createdAt: (e as any).createdAt,
        });
      }
    }
    return { status: 200, jsonBody: { resources } };
  } catch (e: any) { return { status: 500, jsonBody: { error: e?.message } }; }
}
app.http('student-resources', { methods: ['GET'], authLevel: 'anonymous', route: 'student/resources', handler });
