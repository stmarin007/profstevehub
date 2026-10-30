import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import {
  ensureTables,
  labAssignmentsV2Table,
  labTemplatesTable,
  labPodsV2Table,
} from '../lib/db';
import { getSessionUser } from '../lib/auth';

app.http('student-lab-rdp', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'student/lab-rdp',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };

      const courseId = req.query.get('courseId') ?? '';
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

      // Look up assignment
      let assignment: any = null;
      try {
        assignment = await labAssignmentsV2Table().getEntity(courseId, user.email);
      } catch {
        return { status: 404, jsonBody: { error: 'No assignment found' } };
      }
      if (!assignment) return { status: 404, jsonBody: { error: 'No assignment found' } };

      // Get template (to validate templateKey exists)
      let template: any;
      try {
        template = await labTemplatesTable().getEntity('templates', assignment.templateKey as string);
      } catch {
        return { status: 404, jsonBody: { error: 'Template not found' } };
      }

      // Get pod
      let pod: any;
      try {
        pod = await labPodsV2Table().getEntity(assignment.templateKey as string, assignment.podKey as string);
      } catch {
        return { status: 404, jsonBody: { error: 'Pod not found' } };
      }

      // Block professor-only pods
      if ((pod as any).professorOnly === 'true' || (pod as any).professorOnly === true) {
        return { status: 403, jsonBody: { error: 'Forbidden' } };
      }

      // Parse devices and find assigned device
      let devices: any[] = [];
      try { devices = JSON.parse((pod as any).devicesJson ?? '[]'); } catch {}

      const assignedDevice = devices.find((d: any) => d.key === (assignment as any).deviceKey);
      if (!assignedDevice) {
        return { status: 404, jsonBody: { error: 'Assigned device not found' } };
      }

      const rdpHost = assignedDevice?.access?.publicHost ?? '';
      const rdpPort = assignedDevice?.access?.publicPort ?? 3389;
      const vmName = assignedDevice?.name ?? (assignment as any).deviceKey ?? 'VM';

      if (!rdpHost) {
        return { status: 404, jsonBody: { error: 'No RDP host configured for this device' } };
      }

      // Optional username prefill (template opt-in) — password is still typed by the student
      let prefillUser = '';
      if (template?.rdpPrefillUsername === 'true') {
        try {
          const profiles = JSON.parse(template.credentialProfilesJson ?? '{}');
          prefillUser = profiles[assignedDevice.credentialsProfile]?.username ?? '';
        } catch { /* none */ }
      }

      const rdpContent = [
        `full address:s:${rdpHost}:${rdpPort}`,
        ...(prefillUser ? [`username:s:${prefillUser}`] : []),
        `prompt for credentials:i:1`,
        `compression:i:1`,
        `session bpp:i:32`,
        `auto reconnection enabled:i:1`,
        `desktop width:i:1920`,
        `desktop height:i:1080`,
      ].join('\r\n');

      return {
        status: 200,
        body: rdpContent,
        headers: {
          'Content-Type': 'text/plain',
          'Content-Disposition': `attachment; filename="${vmName}.rdp"`,
          'X-Content-Type-Options': 'nosniff',
        },
      };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
