import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import {
  ensureTables,
  labAssignmentsV2Table,
  labPodsV2Table,
} from '../lib/db';
import { getSessionUser } from '../lib/auth';

// FDM credentials for ITSY2301 lab FTDv appliances.
// Server-side only — never in client bundle or non-FM responses.
const FDM_USERNAME = 'admin';
const FDM_PASSWORD = 'PodLab!-Reset#1';

const DATA_IFACE_IDS = ['Ethernet0/0', 'Ethernet0/1', 'Ethernet0/2', 'Ethernet0/3'];

// Authoritative role mapping — Eth0/2 is always SERVERS, Eth0/3 is always DMZ.
const IFACE_ROLE_MAP: Record<string, string> = {
  'Ethernet0/0': 'OUTSIDE',
  'Ethernet0/1': 'INSIDE',
  'Ethernet0/2': 'SERVERS',
  'Ethernet0/3': 'DMZ',
};

app.http('student-ftdv-setup', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'student/ftdv-setup',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();

      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };

      const courseId = req.query.get('courseId') ?? '';
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

      // Get assignment
      let assignment: any;
      try {
        assignment = await labAssignmentsV2Table().getEntity(courseId, user.email);
      } catch {
        return { status: 403, jsonBody: { error: 'No lab assignment found for this course.' } };
      }
      if (!assignment) return { status: 403, jsonBody: { error: 'No lab assignment found.' } };

      // SERVER-SIDE ROLE CHECK — authoritative gate for all other roles
      if ((assignment as any).roleKey !== 'firewall-manager') {
        return { status: 403, jsonBody: { error: 'FTDv Setup is only available to the Firewall Manager.' } };
      }

      // Get pod
      let pod: any;
      try {
        pod = await labPodsV2Table().getEntity(
          (assignment as any).templateKey as string,
          (assignment as any).podKey as string,
        );
      } catch {
        return { status: 404, jsonBody: { error: 'Pod not found.' } };
      }

      // Block professor-only pods — POD08 stays professor-only
      if ((pod as any).professorOnly === 'true' || (pod as any).professorOnly === true) {
        return { status: 403, jsonBody: { error: 'Forbidden — professor-only pod.' } };
      }

      let devices: any[] = [];
      try { devices = JSON.parse((pod as any).devicesJson ?? '[]'); } catch {}

      const firewall = devices.find((d: any) => d.type === 'firewall');
      const allIfaces: any[] = firewall?.interfaces ?? [];

      // Management IP from Management0/0
      const mgmtIface = allIfaces.find((i: any) => i.id === 'Management0/0' && i.address);
      const managementIp: string = mgmtIface?.address ?? '';

      // Active data interfaces (Eth0/0-0/3 with addresses)
      const activeInterfaces = DATA_IFACE_IDS
        .map(id => allIfaces.find((i: any) => i.id === id && i.address && i.prefix != null))
        .filter(Boolean)
        .map((i: any) => ({
          id: i.id,
          role: IFACE_ROLE_MAP[i.id] ?? i.role ?? '',
          address: i.address as string,
          prefix: i.prefix as number,
          subnetMask: '255.255.255.0',
        }));

      return {
        status: 200,
        jsonBody: {
          podName: (pod as any).name ?? '',
          podKey: (pod as any).rowKey ?? (assignment as any).podKey,
          managementIp,
          fdmUrl: managementIp ? `https://${managementIp}` : '',
          fdmCredentials: { username: FDM_USERNAME, password: FDM_PASSWORD },
          activeInterfaces,
        },
      };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message ?? 'Internal error' } };
    }
  },
});
