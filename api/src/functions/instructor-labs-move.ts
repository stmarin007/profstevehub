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

app.http('instructor-labs-move', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/labs/move',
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

      const { courseId, studentEmail, newPodKey, newRoleKey, newDeviceKey } = body;
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };
      if (!studentEmail) return { status: 400, jsonBody: { error: 'studentEmail required' } };
      if (!newPodKey) return { status: 400, jsonBody: { error: 'newPodKey required' } };
      if (!newRoleKey) return { status: 400, jsonBody: { error: 'newRoleKey required' } };
      if (!newDeviceKey) return { status: 400, jsonBody: { error: 'newDeviceKey required' } };

      // Get existing assignment
      let existing: any;
      try {
        existing = await labAssignmentsV2Table().getEntity(courseId, studentEmail);
      } catch {
        return { status: 404, jsonBody: { error: 'Assignment not found' } };
      }

      const fromPodKey = (existing as any).podKey as string;
      const fromRoleKey = (existing as any).roleKey as string;
      const fromDeviceKey = (existing as any).deviceKey as string;

      // Find template
      let templateKey = '';
      for await (const t of labTemplatesTable().listEntities({
        queryOptions: { filter: `PartitionKey eq 'templates'` },
      })) {
        if ((t as any).courseId === courseId) { templateKey = t.rowKey as string; break; }
      }
      if (!templateKey) return { status: 404, jsonBody: { error: 'No template associated with this courseId' } };

      // Validate new pod exists and is not professorOnly
      let newPod: any;
      try {
        newPod = await labPodsV2Table().getEntity(templateKey, newPodKey);
      } catch {
        return { status: 404, jsonBody: { error: 'New pod not found' } };
      }
      if ((newPod as any).professorOnly === 'true' || (newPod as any).professorOnly === true) {
        return { status: 400, jsonBody: { error: 'Cannot move student to professor-only pod' } };
      }

      // Validate new device exists in new pod
      let newDevices: any[] = [];
      try { newDevices = JSON.parse((newPod as any).devicesJson ?? '[]'); } catch {}
      const newDevice = newDevices.find((d: any) => d.key === newDeviceKey);
      if (!newDevice) return { status: 404, jsonBody: { error: 'Device not found in new pod' } };
      if (newDevice.status && newDevice.status !== 'active') {
        return { status: 400, jsonBody: { error: `Device status is '${newDevice.status}', must be active` } };
      }

      // Validate role and device not already taken in new pod
      for await (const a of labAssignmentsV2Table().listEntities({
        queryOptions: { filter: `PartitionKey eq '${courseId}'` },
      })) {
        if ((a as any).status !== 'active') continue;
        if (a.rowKey === studentEmail) continue;
        if ((a as any).podKey !== newPodKey) continue;

        if ((a as any).roleKey === newRoleKey) {
          return { status: 409, jsonBody: { error: `Role '${newRoleKey}' is already assigned in the new pod` } };
        }
        if ((a as any).deviceKey === newDeviceKey) {
          return { status: 409, jsonBody: { error: `Device '${newDeviceKey}' is already assigned in the new pod` } };
        }
      }

      // Update assignment (podKey, roleKey, deviceKey all change)
      await labAssignmentsV2Table().upsertEntity({
        partitionKey: courseId,
        rowKey: studentEmail,
        podKey: newPodKey,
        roleKey: newRoleKey,
        deviceKey: newDeviceKey,
      }, 'Merge');

      await addAudit(courseId, {
        action: 'move',
        studentEmail,
        byEmail: user.email,
        detail: `Moved from pod ${fromPodKey} to pod ${newPodKey}`,
        fromPodKey,
        toPodKey: newPodKey,
        fromRoleKey,
        toRoleKey: newRoleKey,
        fromDeviceKey,
        toDeviceKey: newDeviceKey,
      });

      return { status: 200, jsonBody: { success: true } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
