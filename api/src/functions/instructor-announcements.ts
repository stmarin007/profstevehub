import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { getTableClient, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { v4 as uuidv4 } from 'uuid';

// GET    /api/instructor/announcements?courseId=  — list
// POST   /api/instructor/announcements            — create  { courseId, title, body, importance, publishAt }
// DELETE /api/instructor/announcements            — delete  { courseId, announcementId }

app.http('instructor-announcements', {
  methods: ['GET', 'POST', 'DELETE'],
  route: 'instructor/announcements',
  authLevel: 'anonymous',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    const session = await getSessionUser(req);
    if (!session) return { status: 401, jsonBody: { error: 'Not authenticated' } };
    if (session.role !== 'instructor') return { status: 403, jsonBody: { error: 'Instructor only' } };

    await ensureTables();
    const client = getTableClient('Announcements');

    if (req.method === 'GET') {
      const courseId = new URL(req.url).searchParams.get('courseId');
      const items: object[] = [];
      const iter = courseId
        ? client.listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })
        : client.listEntities();
      for await (const e of iter) {
        items.push({
          id:         e.rowKey,
          sectionId:  e.partitionKey,
          title:      e['title'],
          body:       e['body'],
          importance: e['importance'],
          publishAt:  e['publishAt'],
          createdBy:  e['createdBy'],
        });
      }
      (items as any[]).sort((a, b) => new Date(b.publishAt).getTime() - new Date(a.publishAt).getTime());
      return { status: 200, jsonBody: items };
    }

    if (req.method === 'POST') {
      const body = await req.json() as { courseId: string; title: string; body: string; importance: string; publishAt: string };
      const { courseId, title, body: text, importance, publishAt } = body;
      if (!courseId || !title || !text) return { status: 400, jsonBody: { error: 'courseId, title, body required' } };

      const id = uuidv4();
      const entity = {
        partitionKey: courseId,
        rowKey: id,
        title,
        body: text,
        importance: importance || 'info',
        publishAt: publishAt || new Date().toISOString(),
        createdBy: session.username,
      };
      await client.createEntity(entity);
      return { status: 201, jsonBody: { id, sectionId: courseId, ...entity } };
    }

    // DELETE
    const body = await req.json() as { courseId: string; announcementId: string };
    const { courseId, announcementId } = body;
    if (!courseId || !announcementId) return { status: 400, jsonBody: { error: 'courseId and announcementId required' } };
    try { await client.deleteEntity(courseId, announcementId); } catch (e: any) { if (e.statusCode !== 404) throw e; }
    return { status: 200, jsonBody: { deleted: announcementId } };
  },
});
