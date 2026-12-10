import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { labPodsTable, podAssignmentsTable, studentCoursesTable, usersTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const courseId = req.query.get('courseId') ?? '';
    if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

    // Build pod name lookup
    const podNames: Record<string, string> = {};
    const podHosts: Record<string, string> = {};
    for await (const p of labPodsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      podNames[p.rowKey as string] = (p as any).podName ?? '';
      podHosts[p.rowKey as string] = (p as any).rdpHost ?? '';
    }

    // Build student name lookup from enrolled students
    const studentNames: Record<string, { firstName: string; lastName: string }> = {};
    for await (const sc of studentCoursesTable().listEntities({ queryOptions: { filter: `RowKey eq '${courseId}'` } })) {
      if ((sc as any).status === 'dropped') continue; // dropped students are excluded
      const email = sc.partitionKey as string;
      try {
        const u = await usersTable().getEntity<{ firstName: string; lastName: string }>('users', email);
        studentNames[email] = { firstName: u.firstName, lastName: u.lastName };
      } catch {}
    }

    // Fetch all assignments for this course
    const assignments: any[] = [];
    for await (const a of podAssignmentsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      const email = a.rowKey as string;
      const podId = (a as any).podId as string;
      assignments.push({
        email,
        firstName:  studentNames[email]?.firstName ?? email,
        lastName:   studentNames[email]?.lastName ?? '',
        podId,
        podName:    podNames[podId] ?? podId,
        rdpHost:    podHosts[podId] ?? '',
        vmName:     (a as any).vmName ?? '',
        natPort:    (a as any).natPort ?? null,
        notes:      (a as any).notes ?? '',
        assignedAt: (a as any).assignedAt ?? '',
      });
    }

    // Also return unassigned enrolled students (enrolled but no assignment)
    const assignedEmails = new Set(assignments.map(a => a.email));
    const unassigned: any[] = [];
    for await (const sc of studentCoursesTable().listEntities({ queryOptions: { filter: `RowKey eq '${courseId}'` } })) {
      if ((sc as any).status === 'dropped') continue; // dropped students are excluded
      const email = sc.partitionKey as string;
      if (!assignedEmails.has(email)) {
        unassigned.push({
          email,
          firstName: studentNames[email]?.firstName ?? email,
          lastName:  studentNames[email]?.lastName ?? '',
          podId: null, podName: null, rdpHost: null, vmName: null, natPort: null, notes: null, assignedAt: null,
        });
      }
    }

    const all = [...assignments, ...unassigned].sort((a, b) =>
      `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`)
    );

    return { status: 200, jsonBody: { assignments: all } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-pod-assignments', { methods: ['GET'], authLevel: 'anonymous', route: 'instructor/pod-assignments', handler });
