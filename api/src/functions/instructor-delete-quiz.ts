import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { quizzesTable, quizSubmissionsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const body = await req.json() as { courseId?: string; quizId?: string };
    if (!body.courseId || !body.quizId) return { status: 400, jsonBody: { error: 'courseId and quizId required' } };
    const { courseId, quizId } = body;

    // 1. Delete the quiz entity
    try {
      await quizzesTable().deleteEntity(courseId, quizId);
    } catch {
      return { status: 404, jsonBody: { error: 'Quiz not found' } };
    }

    // 2. Cascade: delete all student submissions for this quiz
    //    QuizSubmissions partitionKey = student email, rowKey = quizId
    const toDelete: { email: string }[] = [];
    for await (const s of quizSubmissionsTable().listEntities({
      queryOptions: { filter: `RowKey eq '${quizId}'` }
    })) {
      toDelete.push({ email: s.partitionKey as string });
    }
    await Promise.all(toDelete.map(({ email }) =>
      quizSubmissionsTable().deleteEntity(email, quizId).catch(() => {})
    ));

    return { status: 200, jsonBody: { ok: true, submissionsDeleted: toDelete.length } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-delete-quiz', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/delete-quiz', handler });
