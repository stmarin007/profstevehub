import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { quizzesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { v4 as uuidv4 } from 'uuid';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const body = await req.json() as {
      courseId?: string; quizId?: string; title?: string; description?: string;
      questions?: unknown[]; availableFrom?: string; availableTo?: string;
      timeLimitMinutes?: number | null; published?: boolean;
      audienceMode?: 'all' | 'selected'; allowedStudents?: string[];
    };

    const { courseId, title, questions, availableFrom, availableTo } = body;
    if (!courseId || !title) return { status: 400, jsonBody: { error: 'courseId and title required' } };

    const quizId = body.quizId || uuidv4();

    await quizzesTable().upsertEntity({
      partitionKey: courseId,
      rowKey: quizId,
      title,
      description: body.description ?? '',
      questionsJson: JSON.stringify(questions ?? []),
      availableFrom: availableFrom ?? '',
      availableTo: availableTo ?? '',
      timeLimitMinutes: body.timeLimitMinutes ?? null,
      published: body.published ?? false,
      audienceMode: body.audienceMode ?? 'all',
      allowedStudentsJson: JSON.stringify(body.allowedStudents ?? []),
      createdAt: body.quizId ? undefined : new Date().toISOString(),
    }, body.quizId ? 'Merge' : 'Replace');

    // On create, set createdAt explicitly
    if (!body.quizId) {
      await quizzesTable().upsertEntity({
        partitionKey: courseId,
        rowKey: quizId,
        createdAt: new Date().toISOString(),
      }, 'Merge');
    }

    return { status: 200, jsonBody: { quizId } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-save-quiz', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/save-quiz', handler });
