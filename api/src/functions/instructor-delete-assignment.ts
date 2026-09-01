import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { assignmentsTable } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const { courseId, assignmentId } = await req.json() as any;
    if (!courseId || !assignmentId) return { status: 400, jsonBody: { error: 'courseId and assignmentId required' } };

    await assignmentsTable().deleteEntity(courseId, assignmentId);
    return { status: 200, jsonBody: { ok: true } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-delete-assignment', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/delete-assignment', handler });
