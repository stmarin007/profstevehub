import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { assignmentsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { randomUUID } from 'crypto';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    try { await ensureTables(); } catch {}
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const body = await req.json() as any;
    const { courseId, categoryId, categoryName, title, description, dueDate, maxPoints,
            allowTextSubmission, allowFileSubmission, published, quizId, labUrl,
            instructionsFileUrl, instructionsFileName,
            id: existingId } = body;

    if (!courseId || !categoryId || !title) return { status: 400, jsonBody: { error: 'courseId, categoryId, title required' } };

    const assignmentId = existingId ?? randomUUID();
    const isNew = !existingId;

    const entity: any = {
      partitionKey: courseId,
      rowKey: assignmentId,
      categoryId,
      categoryName: categoryName ?? '',
      title,
      description: description ?? '',
      dueDate: dueDate ?? '',
      maxPoints: Number(maxPoints) || 0,
      allowTextSubmission: allowTextSubmission !== false,
      allowFileSubmission: allowFileSubmission !== false,
      published: published === true,
      quizId: quizId ?? null,
      labUrl: labUrl ?? null,
      instructionsFileUrl: instructionsFileUrl ?? null,
      instructionsFileName: instructionsFileName ?? null,
      createdAt: isNew ? new Date().toISOString() : undefined,
    };
    if (!isNew) delete entity.createdAt; // don't overwrite createdAt on update

    if (isNew) {
      entity.createdAt = new Date().toISOString();
      await assignmentsTable().createEntity(entity);
    } else {
      await assignmentsTable().upsertEntity(entity, 'Merge');
    }

    return { status: 200, jsonBody: { assignmentId } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-save-assignment', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/save-assignment', handler });
