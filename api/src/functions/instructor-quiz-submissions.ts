import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { quizSubmissionsTable, quizzesTable, studentCoursesTable, usersTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const quizId   = req.query.get('quizId') ?? '';
    const courseId = req.query.get('courseId') ?? '';
    if (!quizId) return { status: 400, jsonBody: { error: 'quizId required' } };

    // Fetch quiz questions to resolve answer options (same approach as student-quiz-result)
    const questionMap: Record<string, any> = {};
    if (courseId) {
      try {
        const quizEntity = await quizzesTable().getEntity<any>(courseId, quizId);
        const questions: any[] = JSON.parse(quizEntity.questionsJson ?? '[]');
        for (const q of questions) {
          questionMap[q.id] = q;
        }
      } catch (e) {
        console.error('[instructor-quiz-submissions] failed to fetch quiz questions:', e);
      }
    }

    // Get all enrolled students for the course
    const enrolledEmails: string[] = [];
    if (courseId) {
      for await (const e of studentCoursesTable().listEntities()) {
        if ((e.rowKey as string) === courseId && (e as any).status !== 'dropped') enrolledEmails.push(e.partitionKey as string);
      }
    }

    // Get all quiz submissions (full scan + JS filter by quizId)
    const subsMap: Record<string, any> = {};
    for await (const s of quizSubmissionsTable().listEntities()) {
      if ((s.rowKey as string) === quizId) {
        subsMap[s.partitionKey as string] = s;
      }
    }

    const emails = enrolledEmails.length > 0 ? enrolledEmails : Object.keys(subsMap);

    const results = await Promise.all(emails.map(async (email) => {
      let firstName = email, lastName = '';
      try {
        const u = await usersTable().getEntity<any>('users', email);
        firstName = u.firstName ?? email;
        lastName  = u.lastName  ?? '';
      } catch { /* ignore */ }

      const s = subsMap[email];
      let answers: Record<string, any> = {};
      let resultsData: Record<string, any> = {};
      try { answers = JSON.parse((s as any)?.answersJson ?? '{}'); } catch {}
      try { resultsData = JSON.parse((s as any)?.resultsJson ?? '{}'); } catch {}

      // Merge question options into results (so frontend can resolve MC/TF answer labels)
      for (const [qId, r] of Object.entries(resultsData)) {
        const q = questionMap[qId];
        if (q?.options) (r as any).options = q.options;
      }

      return {
        email, firstName, lastName,
        submitted: !!s,
        submittedViaCanvas: (s as any)?.submittedViaCanvas ?? false,
        score:       s ? ((s as any).score    ?? 0) : null,
        maxScore:    s ? ((s as any).maxScore  ?? 0) : null,
        submittedAt: s ? ((s as any).submittedAt ?? '') : null,
        pendingGrade: s ? ((s as any).pendingGrade ?? false) : false,
        answers,
        results: resultsData,
      };
    }));

    results.sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName));
    const quizMaxScore = Object.values(questionMap).reduce((sum: number, q: any) => sum + (Number(q.points) || 1), 0);
    return { status: 200, jsonBody: { submissions: results, quizMaxScore } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-quiz-submissions', { methods: ['GET'], authLevel: 'anonymous', route: 'instructor/quiz-submissions', handler });
