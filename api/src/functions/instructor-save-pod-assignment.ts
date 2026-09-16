import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { podAssignmentsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const body = await req.json() as {
      courseId?: string; email?: string; podId?: string;
      vmName?: string; natPort?: number | string; notes?: string;
    };

    const { courseId, email, podId } = body;
    if (!courseId || !email || !podId) {
      return { status: 400, jsonBody: { error: 'courseId, email, and podId required' } };
    }

    await podAssignmentsTable().upsertEntity({
      partitionKey: courseId,
      rowKey: email,
      podId,
      vmName:     body.vmName ?? '',
      natPort:    body.natPort != null ? Number(body.natPort) : null,
      notes:      body.notes ?? '',
      assignedAt: new Date().toISOString(),
    }, 'Replace');

    return { status: 200, jsonBody: { ok: true } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-save-pod-assignment', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/save-pod-assignment', handler });
