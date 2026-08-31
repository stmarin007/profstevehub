import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { studentGradesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const body = await req.json() as { email?: string; courseId?: string; categoryId?: string; points?: number; maxPoints?: number; feedback?: string };
    const { email, courseId, categoryId, points, maxPoints, feedback } = body;
    if (!email || !courseId || !categoryId || points === undefined || maxPoints === undefined) {
      return { status: 400, jsonBody: { error: 'email, courseId, categoryId, points, maxPoints required' } };
    }

    await studentGradesTable().upsertEntity({
      partitionKey: email,
      rowKey: `${courseId}:${categoryId}`,
      courseId,
      categoryId,
      points,
      maxPoints,
      feedback: feedback ?? '',
      gradedAt: new Date().toISOString(),
      gradedBy: user.email,
    }, 'Replace');

    return { status: 200, jsonBody: { ok: true } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-set-grade', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/set-grade', handler });
