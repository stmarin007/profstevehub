import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { quizzesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const body = await req.json() as { courseId?: string; quizId?: string };
    if (!body.courseId || !body.quizId) return { status: 400, jsonBody: { error: 'courseId and quizId required' } };

    try {
      await quizzesTable().deleteEntity(body.courseId, body.quizId);
    } catch {
      return { status: 404, jsonBody: { error: 'Quiz not found' } };
    }

    return { status: 200, jsonBody: { ok: true } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-delete-quiz', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/delete-quiz', handler });
