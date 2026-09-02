import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { quizSubmissionsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const body = await req.json() as { quizId?: string; email?: string; questionId?: string; correct?: boolean };
    const { quizId, email, questionId, correct } = body;
    if (!quizId || !email || !questionId || correct === undefined) {
      return { status: 400, jsonBody: { error: 'quizId, email, questionId, and correct required' } };
    }

    // Fetch submission
    let entity: any;
    try { entity = await quizSubmissionsTable().getEntity(email, quizId); }
    catch { return { status: 404, jsonBody: { error: 'Submission not found' } }; }

    // Parse resultsJson
    let results: Record<string, any> = {};
    try { results = JSON.parse(entity.resultsJson ?? '{}'); } catch { /* ignore */ }

    if (!results[questionId]) return { status: 404, jsonBody: { error: 'Question not found in submission' } };

    // Update this question's grade
    const wasCorrect    = results[questionId].correct;
    const pointsMax     = results[questionId].pointsMax ?? 0;
    results[questionId].correct            = correct;
    results[questionId].pendingManualGrade = false;
    results[questionId].pointsEarned       = correct ? pointsMax : 0;
    results[questionId].manuallyGraded     = true;

    // Recalculate total score from all results
    const newScore = Object.values(results).reduce((sum: number, r: any) => sum + (r.pointsEarned ?? 0), 0);

    // Check if any pending remain
    const stillPending = Object.values(results).some((r: any) => r.pendingManualGrade);

    // Merge-update the submission entity
    await quizSubmissionsTable().upsertEntity({
      partitionKey: email,
      rowKey: quizId,
      resultsJson: JSON.stringify(results),
      score: newScore,
      pendingGrade: stillPending,
    }, 'Merge');

    return { status: 200, jsonBody: { score: newScore, pendingGrade: stillPending } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-grade-answer', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/grade-answer', handler });
