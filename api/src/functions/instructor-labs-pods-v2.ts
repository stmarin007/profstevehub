import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import {
  ensureTables,
  labTemplatesTable,
  labPodsV2Table,
  labAssignmentsV2Table,
} from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { ensureCloudTables, cloudInstancesTable } from '../lib/labCloud';

app.http('instructor-labs-pods-v2', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'instructor/labs/pods-v2',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
      if (user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      const courseId = req.query.get('courseId') ?? '';
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

      // Find template associated with this courseId
      let templateKey = '';
      for await (const t of labTemplatesTable().listEntities({
        queryOptions: { filter: `PartitionKey eq 'templates'` },
      })) {
        if ((t as any).courseId === courseId) {
          templateKey = t.rowKey as string;
          break;
        }
      }
      if (!templateKey) return { status: 404, jsonBody: { error: 'No template associated with this courseId' } };

      // Count assignments per podKey for this course
      const assignmentCounts: Record<string, number> = {};
      for await (const a of labAssignmentsV2Table().listEntities({
        queryOptions: { filter: `PartitionKey eq '${courseId}'` },
      })) {
        const pk = (a as any).podKey as string;
        if (pk) assignmentCounts[pk] = (assignmentCounts[pk] ?? 0) + 1;
      }

      // List all pods for this template (instructors see ALL pods including professorOnly)
      const pods: any[] = [];
      for await (const p of labPodsV2Table().listEntities({
        queryOptions: { filter: `PartitionKey eq '${templateKey}'` },
      })) {
        let devices: any[] = [];
        try { devices = JSON.parse((p as any).devicesJson ?? '[]'); } catch {}

        let networks: any[] = [];
        try { networks = JSON.parse((p as any).networksJson ?? '[]'); } catch {}

        pods.push({
          templateKey,
          podKey: p.rowKey,
          name: (p as any).name ?? '',
          professorOnly: (p as any).professorOnly === 'true' || (p as any).professorOnly === true,
          studentAssignable: (p as any).studentAssignable === 'true' || (p as any).studentAssignable === true,
          status: (p as any).status ?? 'active',
          topologyStatus: (p as any).topologyStatus ?? 'pending',
          topologyImageUrl: (p as any).topologyImageUrl ?? null,
          domain: (p as any).domain ?? '',
          maintenanceMessage: (p as any).maintenanceMessage ?? '',
          networks,
          devices,
          roleSlotKeys: (() => { try { return JSON.parse((p as any).roleSlotKeysJson ?? '[]'); } catch { return []; } })(),
          assignmentCount: assignmentCounts[p.rowKey as string] ?? 0,
        });
      }

      // Optional: student-reported cloud instance IPs (e.g. CYBR 4310 EC2)
      try {
        await ensureCloudTables();
        const inst: Record<string, any> = {};
        for await (const c of cloudInstancesTable().listEntities<any>({ queryOptions: { filter: `PartitionKey eq '${templateKey}'` } })) {
          inst[c.rowKey as string] = { publicIp: c.publicIp ?? '', privateIp: c.privateIp ?? '', updatedByName: c.updatedByName ?? '', updatedAt: c.updatedAt ?? '' };
        }
        for (const p of pods) p.cloudInstance = inst[p.podKey] ?? null;
      } catch { /* optional */ }

      pods.sort((a, b) => a.name.localeCompare(b.name));
      return { status: 200, jsonBody: { templateKey, pods } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
