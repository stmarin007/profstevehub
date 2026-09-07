import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { assignmentSubmissionsTable } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const { assignmentId, email, submittedViaCanvas } = await req.json() as any;
    if (!assignmentId || !email) return { status: 400, jsonBody: { error: 'assignmentId and email required' } };

    const isCanvas = !!submittedViaCanvas;

    if (isCanvas) {
      await assignmentSubmissionsTable().upsertEntity({
        partitionKey: assignmentId,
        rowKey: email,
        submittedViaCanvas: true,
        submitted: true,
        submittedAt: new Date().toISOString(),
        status: 'canvas',
      }, 'Merge');
    } else {
      await assignmentSubmissionsTable().upsertEntity({
        partitionKey: assignmentId,
        rowKey: email,
        submittedViaCanvas: false,
        status: 'not_submitted',
      }, 'Merge');
    }

    return { status: 200, jsonBody: { ok: true } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-mark-canvas-submission', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/mark-canvas-submission',
  handler,
});
