import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { labPodsTable, podAssignmentsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const body = await req.json() as { courseId?: string; podId?: string };
    const { courseId, podId } = body;
    if (!courseId || !podId) return { status: 400, jsonBody: { error: 'courseId and podId required' } };

    // Delete the pod
    await labPodsTable().deleteEntity(courseId, podId).catch(() => {});

    // Delete all student assignments that reference this pod
    const toDelete: { partitionKey: string; rowKey: string }[] = [];
    for await (const a of podAssignmentsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      if ((a as any).podId === podId) {
        toDelete.push({ partitionKey: a.partitionKey as string, rowKey: a.rowKey as string });
      }
    }
    for (const e of toDelete) {
      await podAssignmentsTable().deleteEntity(e.partitionKey, e.rowKey).catch(() => {});
    }

    return { status: 200, jsonBody: { deleted: true, assignmentsRemoved: toDelete.length } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-delete-lab-pod', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/delete-lab-pod', handler });
