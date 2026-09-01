import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { studentGradesTable } from '../lib/db';
import { getSessionUser } from '../lib/auth';

// One-shot utility: wipe all StudentGrades entries for a courseId
async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const { courseId } = await req.json() as any;
    if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

    let deleted = 0;
    const toDelete: { pk: string; rk: string }[] = [];
    for await (const g of studentGradesTable().listEntities({
      queryOptions: { filter: `RowKey ge '${courseId}:' and RowKey lt '${courseId};'` },
    })) {
      toDelete.push({ pk: g.partitionKey as string, rk: g.rowKey as string });
    }
    for (const { pk, rk } of toDelete) {
      try { await studentGradesTable().deleteEntity(pk, rk); deleted++; } catch {}
    }

    return { status: 200, jsonBody: { deleted } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-wipe-grades', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/wipe-grades', handler });
