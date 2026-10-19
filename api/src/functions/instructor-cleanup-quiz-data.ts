/**
 * ONE-TIME cleanup: deletes all Quizzes and QuizSubmissions NOT belonging to sec-ns1-f26 (ITSY 2301).
 * Call once via POST /api/instructor/cleanup-quiz-data with body { confirm: "yes" }
 * Remove this file and its index.ts import after running.
 */
import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { quizzesTable, quizSubmissionsTable } from '../lib/db';
import { getSessionUser } from '../lib/auth';

const KEEP_PARTITIONS = new Set(['sec-ns1-f26', 'sec-os1-f26']); // ITSY 2301 + ITSY 1300 — never touch these

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const body = await req.json() as any;
    if (body?.confirm !== 'yes') {
      return { status: 400, jsonBody: { error: 'Send { "confirm": "yes" } to execute cleanup' } };
    }

    // Step 1: collect all quiz IDs not in sec-ns1-f26
    const quizzesToDelete: { partitionKey: string; rowKey: string; title: string }[] = [];
    const badQuizIds = new Set<string>();

    for await (const q of quizzesTable().listEntities()) {
      if (!KEEP_PARTITIONS.has(q.partitionKey as string)) {
        quizzesToDelete.push({ partitionKey: q.partitionKey as string, rowKey: q.rowKey as string, title: (q as any).title ?? '(untitled)' });
        badQuizIds.add(q.rowKey as string);
      }
    }

    // Step 2: delete those quiz records
    for (const q of quizzesToDelete) {
      await quizzesTable().deleteEntity(q.partitionKey, q.rowKey).catch(() => {});
    }

    // Step 3: find and delete QuizSubmissions for those quiz IDs
    const subsDeleted: { email: string; quizId: string }[] = [];
    for await (const s of quizSubmissionsTable().listEntities()) {
      if (badQuizIds.has(s.rowKey as string)) {
        await quizSubmissionsTable().deleteEntity(s.partitionKey as string, s.rowKey as string).catch(() => {});
        subsDeleted.push({ email: s.partitionKey as string, quizId: s.rowKey as string });
      }
    }

    return {
      status: 200,
      jsonBody: {
        message: 'Cleanup complete',
        quizzesDeleted: quizzesToDelete,
        submissionsDeleted: subsDeleted,
      },
    };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-cleanup-quiz-data', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/cleanup-quiz-data',
  handler,
});
