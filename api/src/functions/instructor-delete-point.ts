import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { pointEventsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();

    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') {
      return { status: 403, jsonBody: { error: 'Instructor access required' } };
    }

    let body: { courseId?: string; eventId?: string };
    try {
      body = await req.json() as { courseId?: string; eventId?: string };
    } catch {
      return { status: 400, jsonBody: { error: 'Invalid request body' } };
    }

    const { courseId, eventId } = body;
    if (!courseId || !eventId) {
      return { status: 400, jsonBody: { error: 'courseId and eventId are required' } };
    }

    try {
      await pointEventsTable().deleteEntity(courseId, eventId);
    } catch {
      return { status: 404, jsonBody: { error: 'Point event not found' } };
    }

    return { status: 200, jsonBody: { ok: true } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message ?? 'Internal server error' } };
  }
}

app.http('instructor-delete-point', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/delete-point',
  handler,
});
