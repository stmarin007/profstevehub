import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { resourcesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };
    const body = await req.json() as any;
    const { courseId, title, description, type, url, content, category, published,
            blobName, fileName, fileSize } = body;
    const resourceId = body.resourceId || crypto.randomUUID();
    await resourcesTable().upsertEntity({
      partitionKey: courseId, rowKey: resourceId,
      title, description: description ?? '', type, url: url ?? null,
      content: content ?? null, category: category ?? 'General',
      published: published ?? false, createdAt: new Date().toISOString(),
      blobName:  blobName  ?? null,
      fileName:  fileName  ?? null,
      fileSize:  fileSize  ?? null,
    }, 'Replace');

    // Persist category so it survives even if all files in it are deleted
    if (category) {
      try {
        let existing: string[] = [];
        try {
          const meta = await resourcesTable().getEntity('__meta__', courseId);
          if ((meta as any).categories) existing = ((meta as any).categories as string).split(',').filter(Boolean);
        } catch { /* first time */ }
        if (!existing.includes(category)) {
          existing.push(category);
          await resourcesTable().upsertEntity({ partitionKey: '__meta__', rowKey: courseId, categories: existing.join(',') }, 'Replace');
        }
      } catch { /* non-critical */ }
    }

    return { status: 200, jsonBody: { resourceId } };
  } catch (e: any) { return { status: 500, jsonBody: { error: e?.message } }; }
}
app.http('instructor-save-resource', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/save-resource', handler });
