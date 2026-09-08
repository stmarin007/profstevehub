import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { quizSubmissionsTable } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const { quizId, email, score, maxScore } = await req.json() as any;
    if (!quizId || !email) return { status: 400, jsonBody: { error: 'quizId and email required' } };

    // QuizSubmissions table: PartitionKey = email, RowKey = quizId
    await quizSubmissionsTable().upsertEntity({
      partitionKey: email,
      rowKey: quizId,
      submittedViaCanvas: true,
      score: Number(score) ?? 0,
      maxScore: Number(maxScore) ?? 0,
      submittedAt: new Date().toISOString(),
      pendingGrade: false,
    }, 'Merge');

    return { status: 200, jsonBody: { ok: true } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-mark-quiz-canvas', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/mark-quiz-canvas',
  handler,
});
