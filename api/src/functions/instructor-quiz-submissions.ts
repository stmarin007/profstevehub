import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { quizSubmissionsTable, usersTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const quizId = req.query.get('quizId') ?? '';
    if (!quizId) return { status: 400, jsonBody: { error: 'quizId required' } };

    const submissions = [];
    for await (const s of quizSubmissionsTable().listEntities({ queryOptions: { filter: `RowKey eq '${quizId}'` } })) {
      const email = s.partitionKey as string;
      let firstName = '', lastName = '';
      try {
        const u = await usersTable().getEntity<{ firstName: string; lastName: string }>('users', email);
        firstName = u.firstName ?? ''; lastName = u.lastName ?? '';
      } catch { /* ignore */ }

      let answers: Record<string, string> = {};
      try { answers = JSON.parse((s as any).answersJson ?? '{}'); } catch { /* ignore */ }

      submissions.push({
        email, firstName, lastName,
        score: (s as any).score ?? 0,
        maxScore: (s as any).maxScore ?? 0,
        submittedAt: (s as any).submittedAt ?? '',
        answers,
      });
    }

    return { status: 200, jsonBody: { submissions } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-quiz-submissions', { methods: ['GET'], authLevel: 'anonymous', route: 'instructor/quiz-submissions', handler });
