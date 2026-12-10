import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { v4 as uuidv4 } from 'uuid';
import {
  ensureTables,
  finalProjectGroupsTable,
  finalProjectEvaluationsTable,
  finalProjectConfigsTable,
  finalProjectTemplatesTable,
  studentCoursesTable,
} from '../lib/db';
import { getSessionUser } from '../lib/auth';

// ── GET /api/instructor/final-project/groups?courseId=X ───────────────────────
app.http('instructor-final-project-groups-get', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'instructor/final-project/groups',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      const courseId = req.query.get('courseId') ?? '';
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

      const groups: any[] = [];
      for await (const g of finalProjectGroupsTable().listEntities({
        queryOptions: { filter: `PartitionKey eq '${courseId}'` },
      })) {
        // Attach evaluation state if it exists
        let evalState = 'none';
        let evalTotal = 0;
        try {
          const e = await finalProjectEvaluationsTable().getEntity(courseId, g.rowKey as string) as any;
          evalState = e.state ?? 'draft';
          evalTotal = e.totalScore ?? 0;
        } catch { /* no eval yet */ }

        groups.push({
          groupId: g.rowKey,
          name: (g as any).name,
          status: (g as any).status ?? 'active',
          members: JSON.parse((g as any).membersJson ?? '[]'),
          createdAt: (g as any).createdAt,
          updatedAt: (g as any).updatedAt,
          evalState,
          evalTotal,
        });
      }

      groups.sort((a, b) => a.name.localeCompare(b.name));
      return { status: 200, jsonBody: { groups } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});

// ── POST /api/instructor/final-project/groups — create ───────────────────────
app.http('instructor-final-project-groups-post', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/final-project/groups',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      const body = await req.json() as { courseId?: string; name?: string; members?: string[] };
      const { courseId, name, members = [] } = body;

      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };
      if (!name?.trim()) return { status: 400, jsonBody: { error: 'Group name required' } };
      if (members.length < 1 || members.length > 5)
        return { status: 400, jsonBody: { error: 'Groups must have 1–5 members' } };

      // Verify all members are enrolled
      const enrolledEmails = new Set<string>();
      for await (const sc of studentCoursesTable().listEntities({
        queryOptions: { filter: `RowKey eq '${courseId}'` },
      })) { if ((sc as any).status !== 'dropped') enrolledEmails.add(sc.partitionKey as string); }

      const notEnrolled = members.filter(e => !enrolledEmails.has(e));
      if (notEnrolled.length > 0)
        return { status: 400, jsonBody: { error: `Not enrolled in this course: ${notEnrolled.join(', ')}` } };

      // Uniqueness and one-active-group checks
      for await (const g of finalProjectGroupsTable().listEntities({
        queryOptions: { filter: `PartitionKey eq '${courseId}' and status eq 'active'` },
      })) {
        if ((g as any).name?.toLowerCase().trim() === name.toLowerCase().trim())
          return { status: 400, jsonBody: { error: `Group name '${name}' already exists in this course` } };
        const existingMembers: string[] = JSON.parse((g as any).membersJson ?? '[]');
        const overlap = members.filter(e => existingMembers.includes(e));
        if (overlap.length > 0)
          return { status: 400, jsonBody: { error: `Student(s) already in a group: ${overlap.join(', ')}` } };
      }

      const groupId = uuidv4();
      const now = new Date().toISOString();
      await finalProjectGroupsTable().createEntity({
        partitionKey: courseId,
        rowKey: groupId,
        groupId,
        courseId,
        name: name.trim(),
        status: 'active',
        membersJson: JSON.stringify(members),
        createdAt: now,
        updatedAt: now,
        createdBy: user.email,
      });

      return { status: 201, jsonBody: { ok: true, groupId } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});

// ── PATCH /api/instructor/final-project/groups — update ──────────────────────
app.http('instructor-final-project-groups-patch', {
  methods: ['PATCH'],
  authLevel: 'anonymous',
  route: 'instructor/final-project/groups',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      const body = await req.json() as { courseId?: string; groupId?: string; name?: string; members?: string[] };
      const { courseId, groupId, name, members } = body;
      if (!courseId || !groupId) return { status: 400, jsonBody: { error: 'courseId and groupId required' } };

      let existing: any;
      try { existing = await finalProjectGroupsTable().getEntity(courseId, groupId); }
      catch { return { status: 404, jsonBody: { error: 'Group not found' } }; }

      if (members !== undefined) {
        if (members.length < 1 || members.length > 5)
          return { status: 400, jsonBody: { error: 'Groups must have 1–5 members' } };

        const enrolledEmails = new Set<string>();
        for await (const sc of studentCoursesTable().listEntities({
          queryOptions: { filter: `RowKey eq '${courseId}'` },
        })) { if ((sc as any).status !== 'dropped') enrolledEmails.add(sc.partitionKey as string); }

        const notEnrolled = members.filter(e => !enrolledEmails.has(e));
        if (notEnrolled.length > 0)
          return { status: 400, jsonBody: { error: `Not enrolled: ${notEnrolled.join(', ')}` } };

        for await (const g of finalProjectGroupsTable().listEntities({
          queryOptions: { filter: `PartitionKey eq '${courseId}' and status eq 'active'` },
        })) {
          if (g.rowKey === groupId) continue;
          const existingMembers: string[] = JSON.parse((g as any).membersJson ?? '[]');
          const overlap = members.filter(e => existingMembers.includes(e));
          if (overlap.length > 0)
            return { status: 400, jsonBody: { error: `Student(s) already in another group: ${overlap.join(', ')}` } };
        }
      }

      if (name !== undefined) {
        for await (const g of finalProjectGroupsTable().listEntities({
          queryOptions: { filter: `PartitionKey eq '${courseId}' and status eq 'active'` },
        })) {
          if (g.rowKey === groupId) continue;
          if ((g as any).name?.toLowerCase().trim() === name.toLowerCase().trim())
            return { status: 400, jsonBody: { error: `Group name '${name}' already exists` } };
        }
      }

      await finalProjectGroupsTable().upsertEntity({
        ...existing,
        name: name?.trim() ?? (existing as any).name,
        membersJson: members !== undefined ? JSON.stringify(members) : (existing as any).membersJson,
        updatedAt: new Date().toISOString(),
        updatedBy: user.email,
      }, 'Replace');

      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});

// ── DELETE /api/instructor/final-project/groups — archive ─────────────────────
app.http('instructor-final-project-groups-delete', {
  methods: ['DELETE'],
  authLevel: 'anonymous',
  route: 'instructor/final-project/groups',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      const body = await req.json() as { courseId?: string; groupId?: string };
      const { courseId, groupId } = body;
      if (!courseId || !groupId) return { status: 400, jsonBody: { error: 'courseId and groupId required' } };

      let existing: any;
      try { existing = await finalProjectGroupsTable().getEntity(courseId, groupId); }
      catch { return { status: 404, jsonBody: { error: 'Group not found' } }; }

      // Always archive (never hard-delete) — preserves evaluation history
      await finalProjectGroupsTable().upsertEntity({
        ...existing,
        status: 'archived',
        updatedAt: new Date().toISOString(),
        updatedBy: user.email,
      }, 'Replace');

      return { status: 200, jsonBody: { ok: true, action: 'archived' } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});

// ── GET /api/instructor/final-project/config?courseId=X ──────────────────────
app.http('instructor-final-project-config', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'instructor/final-project/config',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      const courseId = req.query.get('courseId') ?? '';
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

      const configs: any[] = [];
      for await (const c of finalProjectConfigsTable().listEntities({
        queryOptions: { filter: `PartitionKey eq '${courseId}'` },
      })) {
        const templateKey = c.rowKey as string;
        // Try to load the template to get a human-readable name
        let menuLabel = templateKey;
        try {
          const tmpl = await finalProjectTemplatesTable().getEntity('templates', templateKey) as any;
          menuLabel = tmpl?.menuLabel ?? tmpl?.name ?? templateKey;
        } catch { /* template may not exist yet */ }
        configs.push({
          templateKey,
          menuLabel,
          importKey: (c as any).importKey,
          mappedGradeItemId: (c as any).mappedGradeItemId,
          mappedGradeItemName: (c as any).mappedGradeItemName,
          active: (c as any).active === 'true',
          importedAt: (c as any).importedAt,
          importedBy: (c as any).importedBy,
        });
      }

      return { status: 200, jsonBody: { configs } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
