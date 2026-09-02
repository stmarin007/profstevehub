import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { quizSubmissionsTable, studentCoursesTable, usersTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const quizId   = req.query.get('quizId') ?? '';
    const courseId = req.query.get('courseId') ?? '';
    if (!quizId) return { status: 400, jsonBody: { error: 'quizId required' } };

    // Get all enrolled students for the course (full scan + JS filter — safe against RowKey-only query limits)
    const enrolledEmails: string[] = [];
    if (courseId) {
      for await (const e of studentCoursesTable().listEntities()) {
        if ((e.rowKey as string) === courseId) enrolledEmails.push(e.partitionKey as string);
      }
    }

    // Get all quiz submissions (full scan + JS filter by quizId for reliability)
    const subsMap: Record<string, any> = {};
    for await (const s of quizSubmissionsTable().listEntities()) {
      if ((s.rowKey as string) === quizId) {
        subsMap[s.partitionKey as string] = s;
      }
    }

    // If no courseId provided, fall back to just the submitters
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
      let results: Record<string, any> = {};
      try { answers = JSON.parse((s as any)?.answersJson ?? '{}'); } catch { /* ignore */ }
      try { results = JSON.parse((s as any)?.resultsJson ?? '{}'); } catch { /* ignore */ }

      return {
        email, firstName, lastName,
        submitted: !!s,
        score:       s ? ((s as any).score    ?? 0)  : null,
        maxScore:    s ? ((s as any).maxScore  ?? 0)  : null,
        submittedAt: s ? ((s as any).submittedAt ?? '') : null,
        pendingGrade: s ? ((s as any).pendingGrade ?? false) : false,
        answers,
        results,
      };
    }));

    results.sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName));
    return { status: 200, jsonBody: { submissions: results } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-quiz-submissions', { methods: ['GET'], authLevel: 'anonymous', route: 'instructor/quiz-submissions', handler });
