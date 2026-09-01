import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { assignmentSubmissionsTable } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const { assignmentId, email, points, maxPoints, feedback } = await req.json() as any;
    if (!assignmentId || !email) return { status: 400, jsonBody: { error: 'assignmentId and email required' } };

    // Upsert the submission record with grade info
    await assignmentSubmissionsTable().upsertEntity({
      partitionKey: assignmentId,
      rowKey: email,
      points: Number(points) ?? 0,
      maxPoints: Number(maxPoints) ?? 0,
      feedback: feedback ?? '',
      gradedAt: new Date().toISOString(),
      status: 'graded',
    }, 'Merge');

    return { status: 200, jsonBody: { ok: true } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-grade-submission', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/grade-submission', handler });
