import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { labPodsTable, podAssignmentsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const courseId = req.query.get('courseId') ?? '';
    if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

    // Count assignments per pod
    const assignmentCounts: Record<string, number> = {};
    for await (const a of podAssignmentsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      const podId = (a as any).podId as string;
      if (podId) assignmentCounts[podId] = (assignmentCounts[podId] ?? 0) + 1;
    }

    const pods: any[] = [];
    for await (const p of labPodsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      let devices: any[] = [];
      try { devices = JSON.parse((p as any).devicesJson ?? '[]'); } catch {}
      pods.push({
        podId:            p.rowKey,
        courseId:         p.partitionKey,
        podName:          (p as any).podName ?? '',
        rdpHost:          (p as any).rdpHost ?? '',
        topologyImageUrl: (p as any).topologyImageUrl ?? null,
        notes:            (p as any).notes ?? '',
        devices,
        assignmentCount:  assignmentCounts[p.rowKey as string] ?? 0,
        createdAt:        (p as any).createdAt ?? '',
      });
    }

    pods.sort((a, b) => a.podName.localeCompare(b.podName));
    return { status: 200, jsonBody: { pods } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-lab-pods', { methods: ['GET'], authLevel: 'anonymous', route: 'instructor/lab-pods', handler });
