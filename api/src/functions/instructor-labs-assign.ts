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

app.http('instructor-labs-assign', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/labs/assign',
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

      const { courseId, studentEmail, podKey, roleKey, deviceKey, notes } = body;
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };
      if (!studentEmail) return { status: 400, jsonBody: { error: 'studentEmail required' } };
      if (!podKey) return { status: 400, jsonBody: { error: 'podKey required' } };
      if (!roleKey) return { status: 400, jsonBody: { error: 'roleKey required' } };
      if (!deviceKey) return { status: 400, jsonBody: { error: 'deviceKey required' } };

      // Find template for courseId
      let templateKey = '';
      for await (const t of labTemplatesTable().listEntities({
        queryOptions: { filter: `PartitionKey eq 'templates'` },
      })) {
        if ((t as any).courseId === courseId) { templateKey = t.rowKey as string; break; }
      }
      if (!templateKey) return { status: 404, jsonBody: { error: 'No template associated with this courseId' } };

      // Get pod and validate it's not professorOnly
      let pod: any;
      try {
        pod = await labPodsV2Table().getEntity(templateKey, podKey);
      } catch {
        return { status: 404, jsonBody: { error: 'Pod not found' } };
      }
      if ((pod as any).professorOnly === 'true' || (pod as any).professorOnly === true) {
        return { status: 400, jsonBody: { error: 'Cannot assign student to professor-only pod' } };
      }

      // Parse pod devices
      let devices: any[] = [];
      try { devices = JSON.parse((pod as any).devicesJson ?? '[]'); } catch {}

      // Find device and validate it's active
      const device = devices.find((d: any) => d.key === deviceKey);
      if (!device) return { status: 404, jsonBody: { error: 'Device not found in pod' } };
      if (device.status && device.status !== 'active') {
        return { status: 400, jsonBody: { error: `Device status is '${device.status}', must be active` } };
      }

      // Scan all existing assignments for this course to validate conflicts
      for await (const a of labAssignmentsV2Table().listEntities({
        queryOptions: { filter: `PartitionKey eq '${courseId}'` },
      })) {
        if ((a as any).status !== 'active') continue;
        const aEmail = a.rowKey as string;

        // No existing active assignment for this student
        if (aEmail === studentEmail) {
          return { status: 409, jsonBody: { error: 'Student already has an active assignment in this course' } };
        }

        // Device not already assigned to another active student
        if ((a as any).podKey === podKey && (a as any).deviceKey === deviceKey) {
          return { status: 409, jsonBody: { error: `Device '${deviceKey}' is already assigned to another student` } };
        }

        // Role not already taken in this pod by another student
        if ((a as any).podKey === podKey && (a as any).roleKey === roleKey) {
          return { status: 409, jsonBody: { error: `Role '${roleKey}' is already assigned in this pod` } };
        }
      }

      // Write assignment
      const assignedAt = new Date().toISOString();
      await labAssignmentsV2Table().createEntity({
        partitionKey: courseId,
        rowKey: studentEmail,
        templateKey,
        podKey,
        roleKey,
        deviceKey,
        status: 'active',
        assignedAt,
        assignedBy: user.email,
        notes: notes ?? '',
      });

      await addAudit(courseId, {
        action: 'assign',
        studentEmail,
        byEmail: user.email,
        detail: `Assigned to pod ${podKey}`,
        toPodKey: podKey,
        toRoleKey: roleKey,
        toDeviceKey: deviceKey,
      });

      return { status: 200, jsonBody: { success: true } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
