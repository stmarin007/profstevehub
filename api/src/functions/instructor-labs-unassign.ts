import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import {
  ensureTables,
  labAssignmentsV2Table,
  labAssignmentAuditTable,
} from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function addAudit(courseId: string, data: Record<string, string>): Promise<void> {
  const rk = String(Date.now() * -1 + 9999999999999) + '-' + Math.random().toString(36).slice(2, 7);
  try {
    await labAssignmentAuditTable().createEntity({ partitionKey: courseId, rowKey: rk, ...data });
  } catch { /* non-fatal */ }
}

app.http('instructor-labs-unassign', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/labs/unassign',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
      if (user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      let body: any;
      try {
        body = await req.json();
      } catch {
        return { status: 400, jsonBody: { error: 'Invalid JSON body' } };
      }

      const { courseId, studentEmail } = body;
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };
      if (!studentEmail) return { status: 400, jsonBody: { error: 'studentEmail required' } };

      // Get existing assignment
      let existing: any;
      try {
        existing = await labAssignmentsV2Table().getEntity(courseId, studentEmail);
      } catch {
        return { status: 404, jsonBody: { error: 'Assignment not found' } };
      }

      const fromPodKey = (existing as any).podKey ?? '';
      const fromRoleKey = (existing as any).roleKey ?? '';
      const fromDeviceKey = (existing as any).deviceKey ?? '';

      // Delete the assignment
      await labAssignmentsV2Table().deleteEntity(courseId, studentEmail);

      await addAudit(courseId, {
        action: 'unassign',
        studentEmail,
        byEmail: user.email,
        detail: `Unassigned from pod ${fromPodKey}`,
        fromPodKey,
        fromRoleKey,
        fromDeviceKey,
      });

      return { status: 200, jsonBody: { success: true } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
