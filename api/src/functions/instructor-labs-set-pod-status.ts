import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import {
  ensureTables,
  labPodsV2Table,
  labAssignmentAuditTable,
} from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function addAudit(courseId: string, data: Record<string, string>): Promise<void> {
  const rk = String(Date.now() * -1 + 9999999999999) + '-' + Math.random().toString(36).slice(2, 7);
  try {
    await labAssignmentAuditTable().createEntity({ partitionKey: courseId, rowKey: rk, ...data });
  } catch { /* non-fatal */ }
}

app.http('instructor-labs-set-pod-status', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/labs/set-pod-status',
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

      const { templateKey, podKey, status, maintenanceMessage } = body;
      if (!templateKey) return { status: 400, jsonBody: { error: 'templateKey required' } };
      if (!podKey) return { status: 400, jsonBody: { error: 'podKey required' } };
      if (!status) return { status: 400, jsonBody: { error: 'status required' } };
      if (!['active', 'inactive', 'maintenance'].includes(status)) {
        return { status: 400, jsonBody: { error: "status must be 'active', 'inactive', or 'maintenance'" } };
      }

      // Verify pod exists
      try {
        await labPodsV2Table().getEntity(templateKey, podKey);
      } catch {
        return { status: 404, jsonBody: { error: 'Pod not found' } };
      }

      await labPodsV2Table().upsertEntity({
        partitionKey: templateKey,
        rowKey: podKey,
        status,
        maintenanceMessage: status === 'maintenance' ? (maintenanceMessage ?? '') : '',
      }, 'Merge');

      // Best-effort audit — courseId not in body so we use templateKey as context
      await addAudit(templateKey, {
        action: 'set-pod-status',
        studentEmail: '',
        byEmail: user.email,
        detail: `Pod ${podKey} status set to ${status}`,
      });

      return { status: 200, jsonBody: { success: true } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
