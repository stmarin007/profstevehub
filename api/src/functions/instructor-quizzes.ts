import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { quizzesTable, quizSubmissionsTable, studentCoursesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const courseId = req.query.get('courseId') ?? '';
    if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

    // Count enrolled students
    let enrolledCount = 0;
    for await (const sc of studentCoursesTable().listEntities({ queryOptions: { filter: `RowKey eq '${courseId}'` } })) {
      if ((sc as any).status === 'dropped') continue; // dropped students are not counted
      enrolledCount++;
    }

    // Fetch quizzes for this course
    const quizzes = [];
    for await (const q of quizzesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      const quizId = q.rowKey as string;

      // Count submissions for this quiz
      let submissionCount = 0;
      for await (const _ of quizSubmissionsTable().listEntities({ queryOptions: { filter: `RowKey eq '${quizId}'` } })) {
        submissionCount++;
      }

      let questions = [];
      try { questions = JSON.parse((q as any).questionsJson ?? '[]'); } catch { /* ignore */ }

      quizzes.push({
        quizId,
        courseId,
        title: (q as any).title ?? '',
        description: (q as any).description ?? '',
        questions,
        availableFrom: (q as any).availableFrom ?? '',
        availableTo: (q as any).availableTo ?? '',
        timeLimitMinutes: (q as any).timeLimitMinutes ?? null,
        published: (q as any).published ?? false,
        createdAt: (q as any).createdAt ?? '',
        submissionCount,
        enrolledCount,
      });
    }

    quizzes.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { status: 200, jsonBody: { quizzes } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-quizzes', { methods: ['GET'], authLevel: 'anonymous', route: 'instructor/quizzes', handler });
