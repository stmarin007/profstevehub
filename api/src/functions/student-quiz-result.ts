import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { quizSubmissionsTable, quizzesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user) return { status: 401, jsonBody: { error: 'Not authenticated' } };

    const quizId = req.query.get('quizId') ?? '';
    if (!quizId) return { status: 400, jsonBody: { error: 'quizId required' } };

    let entity: any;
    try { entity = await quizSubmissionsTable().getEntity(user.email, quizId); }
    catch { return { status: 404, jsonBody: { error: 'Submission not found' } }; }

    const pendingGrade = entity.pendingGrade ?? false;

    // Don't reveal results while manual grading is pending
    if (pendingGrade) {
      return { status: 200, jsonBody: { pendingGrade: true, score: entity.score, maxScore: entity.maxScore } };
    }

    let results: Record<string, any> = {};
    try { results = JSON.parse(entity.resultsJson ?? '{}'); } catch { /* ignore */ }

    // Fetch quiz questions to enrich results with options (resolves numeric answers to readable text)
    try {
      const courseId = entity.courseId as string;
      if (courseId) {
        const quizEntity = await quizzesTable().getEntity<any>(courseId, quizId);
        const questions: any[] = JSON.parse((quizEntity as any).questionsJson ?? '[]');
        for (const q of questions) {
          if (results[q.id] && q.options) {
            results[q.id].options = q.options;
          }
        }
      }
    } catch { /* ignore — results still returned without option texts */ }

    return { status: 200, jsonBody: {
      pendingGrade: false,
      score: entity.score ?? 0,
      maxScore: entity.maxScore ?? 0,
      submittedAt: entity.submittedAt ?? '',
      results,
    }};
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('student-quiz-result', { methods: ['GET'], authLevel: 'anonymous', route: 'student/quiz-result', handler });
