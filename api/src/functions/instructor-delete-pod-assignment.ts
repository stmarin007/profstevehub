import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { podAssignmentsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const body = await req.json() as { courseId?: string; email?: string };
    const { courseId, email } = body;
    if (!courseId || !email) return { status: 400, jsonBody: { error: 'courseId and email required' } };

    await podAssignmentsTable().deleteEntity(courseId, email).catch(() => {});
    return { status: 200, jsonBody: { ok: true } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-delete-pod-assignment', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/delete-pod-assignment', handler });
