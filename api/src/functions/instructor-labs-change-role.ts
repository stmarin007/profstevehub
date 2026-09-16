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

app.http('instructor-labs-change-role', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/labs/change-role',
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

      const { courseId, studentEmail, newRoleKey } = body;
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };
      if (!studentEmail) return { status: 400, jsonBody: { error: 'studentEmail required' } };
      if (!newRoleKey) return { status: 400, jsonBody: { error: 'newRoleKey required' } };

      // Get existing assignment
      let existing: any;
      try {
        existing = await labAssignmentsV2Table().getEntity(courseId, studentEmail);
      } catch {
        return { status: 404, jsonBody: { error: 'Assignment not found' } };
      }

      const podKey = (existing as any).podKey as string;
      const oldRoleKey = (existing as any).roleKey as string;

      // Validate: newRoleKey not already used in same pod by another active student
      for await (const a of labAssignmentsV2Table().listEntities({
        queryOptions: { filter: `PartitionKey eq '${courseId}'` },
      })) {
        if ((a as any).status !== 'active') continue;
        if (a.rowKey === studentEmail) continue;
        if ((a as any).podKey === podKey && (a as any).roleKey === newRoleKey) {
          return { status: 409, jsonBody: { error: `Role '${newRoleKey}' is already assigned in this pod` } };
        }
      }

      // Update role
      await labAssignmentsV2Table().upsertEntity({
        partitionKey: courseId,
        rowKey: studentEmail,
        roleKey: newRoleKey,
      }, 'Merge');

      await addAudit(courseId, {
        action: 'change-role',
        studentEmail,
        byEmail: user.email,
        detail: `Role changed from ${oldRoleKey} to ${newRoleKey}`,
        fromRoleKey: oldRoleKey,
        toRoleKey: newRoleKey,
      });

      return { status: 200, jsonBody: { success: true } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
