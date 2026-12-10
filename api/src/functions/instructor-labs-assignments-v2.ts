import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import {
  ensureTables,
  labTemplatesTable,
  labPodsV2Table,
  labAssignmentsV2Table,
  studentCoursesTable,
  usersTable,
} from '../lib/db';
import { getSessionUser } from '../lib/auth';

app.http('instructor-labs-assignments-v2', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'instructor/labs/assignments-v2',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
      if (user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      const courseId = req.query.get('courseId') ?? '';
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

      // Find template for this courseId
      let templateKey = '';
      let roles: any[] = [];
      for await (const t of labTemplatesTable().listEntities({
        queryOptions: { filter: `PartitionKey eq 'templates'` },
      })) {
        if ((t as any).courseId === courseId) {
          templateKey = t.rowKey as string;
          try { roles = JSON.parse((t as any).rolesJson ?? '[]'); } catch {}
          break;
        }
      }

      // Build pod name lookup
      const podNames: Record<string, string> = {};
      if (templateKey) {
        for await (const p of labPodsV2Table().listEntities({
          queryOptions: { filter: `PartitionKey eq '${templateKey}'` },
        })) {
          podNames[p.rowKey as string] = (p as any).name ?? (p.rowKey as string);
        }
      }

      // Role name lookup
      const roleNames: Record<string, string> = {};
      for (const r of roles) {
        roleNames[r.key] = r.name;
      }

      // Collect all existing assignments
      const assignmentMap: Record<string, any> = {};
      for await (const a of labAssignmentsV2Table().listEntities({
        queryOptions: { filter: `PartitionKey eq '${courseId}'` },
      })) {
        const email = a.rowKey as string;
        assignmentMap[email] = {
          templateKey: (a as any).templateKey ?? templateKey,
          podKey: (a as any).podKey ?? '',
          podName: podNames[(a as any).podKey] ?? (a as any).podKey ?? '',
          roleKey: (a as any).roleKey ?? '',
          roleName: roleNames[(a as any).roleKey] ?? (a as any).roleKey ?? '',
          deviceKey: (a as any).deviceKey ?? '',
          status: (a as any).status ?? 'active',
          assignedAt: (a as any).assignedAt ?? '',
          assignedBy: (a as any).assignedBy ?? '',
          notes: (a as any).notes ?? '',
        };
      }

      // Collect enrolled students
      const students: any[] = [];
      const seenEmails = new Set<string>();

      for await (const sc of studentCoursesTable().listEntities({
        queryOptions: { filter: `RowKey eq '${courseId}'` },
      })) {
        if ((sc as any).status === 'dropped') continue; // dropped students are excluded
        const email = sc.partitionKey as string;
        if (seenEmails.has(email)) continue;
        seenEmails.add(email);

        let firstName = '';
        let lastName = '';
        let username = '';
        try {
          const u = await usersTable().getEntity<{
            firstName: string; lastName: string; username: string;
          }>('users', email);
          firstName = u.firstName ?? '';
          lastName = u.lastName ?? '';
          username = u.username ?? '';
        } catch {}

        students.push({
          email,
          firstName,
          lastName,
          username,
          assignment: assignmentMap[email] ?? null,
        });
      }

      students.sort((a, b) =>
        `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`)
      );

      return { status: 200, jsonBody: { templateKey, students } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
