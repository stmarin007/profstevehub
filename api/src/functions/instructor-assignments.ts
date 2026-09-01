import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { assignmentsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    try { await ensureTables(); } catch {}
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const courseId = req.query.get('courseId') ?? '';
    if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

    const assignments: any[] = [];
    for await (const a of assignmentsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      assignments.push({
        id: a.rowKey,
        courseId: a.partitionKey,
        categoryId: (a as any).categoryId,
        categoryName: (a as any).categoryName,
        title: (a as any).title,
        description: (a as any).description ?? '',
        dueDate: (a as any).dueDate ?? '',
        maxPoints: (a as any).maxPoints ?? 0,
        allowTextSubmission: (a as any).allowTextSubmission ?? true,
        allowFileSubmission: (a as any).allowFileSubmission ?? true,
        published: (a as any).published ?? false,
        quizId: (a as any).quizId ?? null,
        labUrl: (a as any).labUrl ?? null,
        createdAt: (a as any).createdAt ?? '',
      });
    }

    assignments.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { status: 200, jsonBody: { assignments } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-assignments', { methods: ['GET'], authLevel: 'anonymous', route: 'instructor/assignments', handler });
