import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { resourcesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };
    const courseId = req.query.get('courseId') ?? '';
    const resources: any[] = [];
    for await (const e of resourcesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      resources.push({
        resourceId: e.rowKey, courseId: e.partitionKey,
        title: (e as any).title, description: (e as any).description,
        type: (e as any).type, url: (e as any).url ?? null,
        content: (e as any).content ?? null, category: (e as any).category ?? 'General',
        published: (e as any).published ?? false,
        blobName: (e as any).blobName ?? null,
        fileName: (e as any).fileName ?? null,
        fileSize: (e as any).fileSize ?? null,
        createdAt: (e as any).createdAt,
      });
    }
    resources.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));

    // Load persisted categories (survive file deletion)
    let persisted: string[] = [];
    try {
      const meta = await resourcesTable().getEntity('__meta__', courseId);
      if ((meta as any).categories) persisted = ((meta as any).categories as string).split(',').filter(Boolean);
    } catch { /* not created yet */ }
    const resourceCats = resources.map(r => r.category).filter(Boolean);
    const categories = [...new Set([...persisted, ...resourceCats])].sort();

    return { status: 200, jsonBody: { resources, categories } };
  } catch (e: any) { return { status: 500, jsonBody: { error: e?.message } }; }
}
app.http('instructor-resources', { methods: ['GET'], authLevel: 'anonymous', route: 'instructor/resources', handler });
