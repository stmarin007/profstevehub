import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { ensureTables, labPodsV2Table } from '../lib/db';
import { getSessionUser } from '../lib/auth';

app.http('instructor-labs-set-vm-status', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/labs/set-vm-status',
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

      const { templateKey, podKey, deviceKey, status, maintenanceMessage } = body;
      if (!templateKey) return { status: 400, jsonBody: { error: 'templateKey required' } };
      if (!podKey) return { status: 400, jsonBody: { error: 'podKey required' } };
      if (!deviceKey) return { status: 400, jsonBody: { error: 'deviceKey required' } };
      if (!status) return { status: 400, jsonBody: { error: 'status required' } };
      if (!['active', 'inactive', 'maintenance'].includes(status)) {
        return { status: 400, jsonBody: { error: "status must be 'active', 'inactive', or 'maintenance'" } };
      }

      // Get pod entity
      let pod: any;
      try {
        pod = await labPodsV2Table().getEntity(templateKey, podKey);
      } catch {
        return { status: 404, jsonBody: { error: 'Pod not found' } };
      }

      // Parse and update devices
      let devices: any[] = [];
      try { devices = JSON.parse((pod as any).devicesJson ?? '[]'); } catch {}

      const deviceIndex = devices.findIndex((d: any) => d.key === deviceKey);
      if (deviceIndex === -1) {
        return { status: 404, jsonBody: { error: 'Device not found in pod' } };
      }

      devices[deviceIndex] = {
        ...devices[deviceIndex],
        status,
        maintenanceMessage: status === 'maintenance' ? (maintenanceMessage ?? '') : '',
      };

      // Save updated devicesJson back
      await labPodsV2Table().upsertEntity({
        partitionKey: templateKey,
        rowKey: podKey,
        devicesJson: JSON.stringify(devices),
      }, 'Merge');

      return { status: 200, jsonBody: { success: true } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
