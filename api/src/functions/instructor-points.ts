import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { getTableClient, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { v4 as uuidv4 } from 'uuid';

// GET  /api/instructor/points  — list all point events (optionally ?courseId=)
// POST /api/instructor/points  — award points to one or all students

app.http('instructor-points', {
  methods: ['GET', 'POST', 'DELETE'],
  route: 'instructor/points',
  authLevel: 'anonymous',
  handler: async (req: HttpRequest, ctx: InvocationContext): Promise<HttpResponseInit> => {
    const session = await getSessionUser(req);
    if (!session) return { status: 401, jsonBody: { error: 'Not authenticated' } };
    if (session.role !== 'instructor') return { status: 403, jsonBody: { error: 'Instructor only' } };

    await ensureTables();

    if (req.method === 'GET') {
      const courseId = new URL(req.url).searchParams.get('courseId');
      const client = getTableClient('PointEvents');
      const events: object[] = [];

      const filter = courseId
        ? `PartitionKey eq '${courseId}'`
        : undefined;

      const iter = filter
        ? client.listEntities({ queryOptions: { filter } })
        : client.listEntities();

      for await (const entity of iter) {
        events.push({
          id:              entity.rowKey,
          sectionId:       entity.partitionKey,
          studentUsername: entity['studentUsername'],
          studentEmail:    entity['studentEmail'],
          category:        entity['category'],
          label:           entity['label'],
          points:          entity['points'],
          note:            entity['note'] ?? null,
          awardedAt:       entity['awardedAt'],
          awardedBy:       entity['awardedBy'],
        });
      }

      // Sort newest first
      (events as any[]).sort((a: any, b: any) =>
        new Date(b.awardedAt).getTime() - new Date(a.awardedAt).getTime()
      );

      return { status: 200, jsonBody: events };
    }

    // DELETE — remove a point event by courseId + eventId
    if (req.method === 'DELETE') {
      const body = await req.json() as { courseId: string; eventId: string };
      const { courseId, eventId } = body;
      if (!courseId || !eventId) {
        return { status: 400, jsonBody: { error: 'courseId and eventId required' } };
      }
      const client = getTableClient('PointEvents');
      try {
        await client.deleteEntity(courseId, eventId);
      } catch (e: any) {
        if (e.statusCode !== 404) throw e; // 404 = already gone, ok
      }
      return { status: 200, jsonBody: { deleted: eventId } };
    }

    // POST — award points
    const body = await req.json() as {
      courseId: string;
      studentUsernames: string[];   // array of usernames, or empty means all in course
      category: string;
      label: string;
      points: number;
      note?: string;
    };

    const { courseId, studentUsernames, category, label, points, note } = body;
    if (!courseId || !category || !label || !points || !studentUsernames?.length) {
      return { status: 400, jsonBody: { error: 'Missing required fields' } };
    }

    const client = getTableClient('PointEvents');
    const now = new Date().toISOString();
    const created: object[] = [];

    for (const username of studentUsernames) {
      const id = uuidv4();
      const entity = {
        partitionKey:    courseId,
        rowKey:          id,
        studentUsername: username,
        category,
        label,
        points: Number(points),
        note:   note ?? '',
        awardedAt: now,
        awardedBy: session.username,
      };
      await client.createEntity(entity);
      created.push({ id, ...entity });
    }

    return { status: 201, jsonBody: created };
  },
});
