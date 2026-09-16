import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { labPodsTable, podAssignmentsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user) return { status: 401, jsonBody: { error: 'Not authenticated' } };

    const courseId = req.query.get('courseId') ?? '';
    if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

    // Check if any pods exist for this course
    let hasPods = false;
    const podsMap: Record<string, any> = {};
    for await (const p of labPodsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      hasPods = true;
      podsMap[p.rowKey as string] = p;
    }

    if (!hasPods) {
      return { status: 200, jsonBody: { hasPods: false, assigned: false } };
    }

    // Look up this student's assignment
    let assignment: any = null;
    try {
      assignment = await podAssignmentsTable().getEntity(courseId, user.email);
    } catch { /* not assigned */ }

    if (!assignment) {
      return { status: 200, jsonBody: { hasPods: true, assigned: false } };
    }

    const pod = podsMap[assignment.podId as string];
    if (!pod) {
      // Assignment references a deleted pod
      return { status: 200, jsonBody: { hasPods: true, assigned: false } };
    }

    let devices: any[] = [];
    try { devices = JSON.parse((pod as any).devicesJson ?? '[]'); } catch {}

    return {
      status: 200,
      jsonBody: {
        hasPods: true,
        assigned: true,
        pod: {
          podId:            pod.rowKey,
          podName:          (pod as any).podName ?? '',
          rdpHost:          (pod as any).rdpHost ?? '',
          topologyImageUrl: (pod as any).topologyImageUrl ?? null,
          notes:            (pod as any).notes ?? '',
          devices,
        },
        assignment: {
          vmName:     (assignment as any).vmName ?? '',
          natPort:    (assignment as any).natPort ?? null,
          notes:      (assignment as any).notes ?? '',
          assignedAt: (assignment as any).assignedAt ?? '',
        },
      },
    };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('student-my-pod', { methods: ['GET'], authLevel: 'anonymous', route: 'student/my-pod', handler });
