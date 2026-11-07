import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import {
  ensureTables,
  labAssignmentsV2Table,
  labTemplatesTable,
  labPodsV2Table,
  usersTable,
} from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { ensureCloudTables, getCloudAccess, getCloudInstance } from '../lib/labCloud';

app.http('student-lab-assignment', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'student/lab-assignment',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };

      const courseId = req.query.get('courseId') ?? '';
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

      // 1. Look up assignment
      let assignment: any = null;
      try {
        assignment = await labAssignmentsV2Table().getEntity(courseId, user.email);
      } catch {
        return { status: 200, jsonBody: { assigned: false } };
      }
      if (!assignment) return { status: 200, jsonBody: { assigned: false } };

      // 2. Get template
      let template: any;
      try {
        template = await labTemplatesTable().getEntity('templates', assignment.templateKey as string);
      } catch {
        return { status: 200, jsonBody: { assigned: false } };
      }

      // 3. Parse roles and credentialProfiles
      let roles: any[] = [];
      try { roles = JSON.parse((template as any).rolesJson ?? '[]'); } catch {}

      let credProfiles: Record<string, { username: string; password: string }> = {};
      try { credProfiles = JSON.parse((template as any).credentialProfilesJson ?? '{}'); } catch {}

      // 4. Get pod
      let pod: any;
      try {
        pod = await labPodsV2Table().getEntity(assignment.templateKey as string, assignment.podKey as string);
      } catch {
        return { status: 200, jsonBody: { assigned: false } };
      }

      // 6. Parse devices and networks
      let devices: any[] = [];
      try { devices = JSON.parse((pod as any).devicesJson ?? '[]'); } catch {}

      let networks: any[] = [];
      try { networks = JSON.parse((pod as any).networksJson ?? '[]'); } catch {}

      // 7. Find assigned device
      const assignedDevice = devices.find((d: any) => d.key === (assignment as any).deviceKey);

      // 8. Find role
      const assignedRole = roles.find((r: any) => r.key === (assignment as any).roleKey);

      // 9. Build group from all assignments in this course with same podKey
      const group: any[] = [];
      for await (const a of labAssignmentsV2Table().listEntities({
        queryOptions: { filter: `PartitionKey eq '${courseId}'` },
      })) {
        if ((a as any).podKey !== (assignment as any).podKey) continue;

        const memberEmail = a.rowKey as string;
        let firstName = '';
        let lastName = '';
        try {
          const u = await usersTable().getEntity<{ firstName: string; lastName: string }>('users', memberEmail);
          firstName = u.firstName ?? '';
          lastName = u.lastName ?? '';
        } catch {}

        const memberDevice = devices.find((d: any) => d.key === (a as any).deviceKey);
        const memberRole = roles.find((r: any) => r.key === (a as any).roleKey);
        const isSelf = memberEmail === user.email;

        group.push({
          name: `${firstName} ${lastName}`.trim() || (isSelf ? `${user.firstName} ${user.lastName}` : ''),
          roleKey: (a as any).roleKey ?? '',
          roleName: memberRole?.name ?? (a as any).roleKey ?? '',
          vmName: memberDevice?.name ?? (a as any).deviceKey ?? '',
          isSelf,
        });
      }

      // 10. Shared systems — any device with shared:true, regardless of type
      const sharedSystems: any[] = [];
      for (const d of devices) {
        if (d.shared === true || d.shared === 'true') {
          const creds = credProfiles[d.credentialsProfile] ?? null;
          sharedSystems.push({
            key: d.key,
            displayName: d.displayName ?? d.name,
            type: d.type,
            address: d.address ?? '',
            zone: d.zone ?? '',
            credentials: creds,
            // Optional per-system services (website URL, SSH command, onion address…)
            services: Array.isArray(d.services) ? d.services : [],
            description: d.description ?? '',
          });
        }
      }

      // 11. FTDv interfaces
      // Server filters: portGroupVisibility=professor-only and Diagnostic (infrastructure-only).
      // Management0/0 is intentionally passed through so the PDF can include it.
      // The PDF whitelist (client-side) decides which of the remaining interfaces to render.
      let ftdvInterfaces: any[] = [];
      let ftdvVpn: { publicHost: string; publicPort: number } | null = null;
      const firewall = devices.find((d: any) => d.type === 'firewall');
      if (firewall && Array.isArray(firewall.interfaces)) {
        ftdvInterfaces = firewall.interfaces
          .filter((iface: any) =>
            iface.portGroupVisibility !== 'professor-only' &&
            iface.role !== 'Diagnostic'
          )
          .map((iface: any) => ({
            id:      iface.id ?? iface.vmwareAdapter ?? '',
            role:    iface.role ?? '',
            address: iface.address ?? null,
            prefix:  iface.prefix ?? null,
          }));
      }
      if (firewall?.vpn) {
        ftdvVpn = {
          publicHost: firewall.vpn.publicHost ?? '',
          publicPort: Number(firewall.vpn.publicPort) || 0,
        };
      }

      // 12. Filter networks — exclude OUTSIDE shared networks
      const studentNetworks = networks.filter((n: any) => {
        if (n.zone === 'OUTSIDE' && (n.shared === true || n.shared === 'true')) return false;
        return true;
      });

      // 13. Credentials for assigned device
      let credentials: { username: string; password: string } | null = null;
      if (assignedDevice?.credentialsProfile && credProfiles[assignedDevice.credentialsProfile]) {
        credentials = credProfiles[assignedDevice.credentialsProfile];
      }

      // 13b. Optional per-pod cloud access (e.g. CYBR 4310 AWS) — null for pods without it
      let cloudAccess: any = null;
      let cloudInstance: any = null;
      try {
        await ensureCloudTables();
        cloudAccess = await getCloudAccess(assignment.templateKey as string, pod.rowKey as string);
        if (cloudAccess) cloudInstance = await getCloudInstance(assignment.templateKey as string, pod.rowKey as string);
      } catch { /* never block the page */ }

      // 14. RDP info from assigned device
      const rdpHost = assignedDevice?.access?.publicHost ?? '';
      const rdpPort = assignedDevice?.access?.publicPort ?? null;

      return {
        status: 200,
        jsonBody: {
          assigned: true,
          assignment: {
            podKey: pod.rowKey,
            podName: (pod as any).name ?? '',
            podStatus: (pod as any).status ?? 'active',
            domain: (pod as any).domain ?? '',
            topologyImageUrl: (pod as any).topologyImageUrl ?? null,
            topologyStatus: (pod as any).topologyStatus ?? 'pending',
            roleKey: (assignment as any).roleKey ?? '',
            roleName: assignedRole?.name ?? '',
            roleResponsibilities: assignedRole?.responsibilities ?? [],
            deviceKey: (assignment as any).deviceKey ?? '',
            vmName: assignedDevice?.name ?? '',
            vmDisplayName: assignedDevice?.displayName ?? assignedDevice?.name ?? '',
            vmType: assignedDevice?.type ?? '',
            vmStatus: assignedDevice?.status ?? 'active',
            rdpHost,
            rdpPort,
            credentials,
            group,
            networks: studentNetworks,
            sharedSystems,
            ftdvInterfaces,
            ftdvVpn,
            studentNotes: (() => { try { return JSON.parse((template as any).studentNotesJson ?? '[]'); } catch { return []; } })(),
            rdpUsername: (template as any).rdpPrefillUsername === 'true' ? (credentials?.username ?? '') : '',
            cloudAccess,
            cloudInstance,
          },
        },
      };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
