import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import {
  ensureTables,
  labTemplatesTable,
  labPodsV2Table,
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

app.http('instructor-labs-change-vm', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/labs/change-vm',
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

      const { courseId, studentEmail, newDeviceKey } = body;
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };
      if (!studentEmail) return { status: 400, jsonBody: { error: 'studentEmail required' } };
      if (!newDeviceKey) return { status: 400, jsonBody: { error: 'newDeviceKey required' } };

      // Get existing assignment
      let existing: any;
      try {
        existing = await labAssignmentsV2Table().getEntity(courseId, studentEmail);
      } catch {
        return { status: 404, jsonBody: { error: 'Assignment not found' } };
      }

      const podKey = (existing as any).podKey as string;
      const oldDeviceKey = (existing as any).deviceKey as string;

      // Find template
      let templateKey = '';
      for await (const t of labTemplatesTable().listEntities({
        queryOptions: { filter: `PartitionKey eq 'templates'` },
      })) {
        if ((t as any).courseId === courseId) { templateKey = t.rowKey as string; break; }
      }

      // Get pod to validate device exists and is active
      if (templateKey) {
        try {
          const pod = await labPodsV2Table().getEntity(templateKey, podKey);
          let devices: any[] = [];
          try { devices = JSON.parse((pod as any).devicesJson ?? '[]'); } catch {}

          const device = devices.find((d: any) => d.key === newDeviceKey);
          if (!device) return { status: 404, jsonBody: { error: 'Device not found in pod' } };
          if (device.status && device.status !== 'active') {
            return { status: 400, jsonBody: { error: `Device status is '${device.status}', must be active` } };
          }
        } catch {
          // If pod lookup fails, we proceed without device status validation
        }
      }

      // Validate: newDeviceKey not already assigned to another active student
      for await (const a of labAssignmentsV2Table().listEntities({
        queryOptions: { filter: `PartitionKey eq '${courseId}'` },
      })) {
        if ((a as any).status !== 'active') continue;
        if (a.rowKey === studentEmail) continue;
        if ((a as any).podKey === podKey && (a as any).deviceKey === newDeviceKey) {
          return { status: 409, jsonBody: { error: `Device '${newDeviceKey}' is already assigned to another student` } };
        }
      }

      // Update device
      await labAssignmentsV2Table().upsertEntity({
        partitionKey: courseId,
        rowKey: studentEmail,
        deviceKey: newDeviceKey,
      }, 'Merge');

      await addAudit(courseId, {
        action: 'change-vm',
        studentEmail,
        byEmail: user.email,
        detail: `VM changed from ${oldDeviceKey} to ${newDeviceKey}`,
        fromDeviceKey: oldDeviceKey,
        toDeviceKey: newDeviceKey,
      });

      return { status: 200, jsonBody: { success: true } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
