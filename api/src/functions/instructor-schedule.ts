import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { getTableClient, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { v4 as uuidv4 } from 'uuid';

// GET    /api/instructor/schedule?courseId=  — list
// POST   /api/instructor/schedule            — create
// PATCH  /api/instructor/schedule            — update { courseId, itemId, ...fields }
// DELETE /api/instructor/schedule            — delete { courseId, itemId }

app.http('instructor-schedule', {
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  route: 'instructor/schedule',
  authLevel: 'anonymous',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    const session = await getSessionUser(req);
    if (!session) return { status: 401, jsonBody: { error: 'Not authenticated' } };
    if (session.role !== 'instructor') return { status: 403, jsonBody: { error: 'Instructor only' } };

    await ensureTables();
    const client = getTableClient('ScheduleItems');

    const entityToItem = (e: any) => ({
      itemId:             e.rowKey,
      sectionId:          e.partitionKey,
      type:               e['type'],
      title:              e['title'],
      startsAt:           e['startsAt'],
      dueAt:              e['dueAt'] || undefined,
      description:        e['description'] || undefined,
      estimatedMinutes:   e['estimatedMinutes'] ? Number(e['estimatedMinutes']) : undefined,
      changeStatus:       e['changeStatus'] || undefined,
    });

    if (req.method === 'GET') {
      const courseId = new URL(req.url).searchParams.get('courseId');
      const items: object[] = [];
      const iter = courseId
        ? client.listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })
        : client.listEntities();
      for await (const e of iter) items.push(entityToItem(e));
      (items as any[]).sort((a: any, b: any) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
      return { status: 200, jsonBody: items };
    }

    if (req.method === 'POST') {
      const body = await req.json() as { courseId: string; type: string; title: string; startsAt: string; dueAt?: string; description?: string; estimatedMinutes?: number; changeStatus?: string };
      const { courseId, type, title, startsAt } = body;
      if (!courseId || !type || !title || !startsAt) return { status: 400, jsonBody: { error: 'courseId, type, title, startsAt required' } };

      const id = uuidv4();
      const entity: Record<string, any> = {
        partitionKey:       courseId,
        rowKey:             id,
        type,
        title,
        startsAt,
        dueAt:              body.dueAt || '',
        description:        body.description || '',
        estimatedMinutes:   body.estimatedMinutes ?? null,
        changeStatus:       body.changeStatus || '',
      };
      await client.createEntity(entity as any);
      return { status: 201, jsonBody: entityToItem({ ...entity, partitionKey: courseId, rowKey: id }) };
    }

    if (req.method === 'PATCH') {
      const body = await req.json() as { courseId: string; itemId: string; [key: string]: any };
      const { courseId, itemId, ...fields } = body;
      if (!courseId || !itemId) return { status: 400, jsonBody: { error: 'courseId and itemId required' } };
      const entity: Record<string, any> = { partitionKey: courseId, rowKey: itemId };
      for (const [k, v] of Object.entries(fields)) entity[k] = v ?? '';
      await client.updateEntity(entity as any, 'Merge');
      return { status: 200, jsonBody: { updated: itemId } };
    }

    // DELETE
    const body = await req.json() as { courseId: string; itemId: string };
    const { courseId, itemId } = body;
    if (!courseId || !itemId) return { status: 400, jsonBody: { error: 'courseId and itemId required' } };
    try { await client.deleteEntity(courseId, itemId); } catch (e: any) { if (e.statusCode !== 404) throw e; }
    return { status: 200, jsonBody: { deleted: itemId } };
  },
});
