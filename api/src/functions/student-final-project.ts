import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import {
  ensureTables,
  finalProjectConfigsTable,
  finalProjectTemplatesTable,
  finalProjectGroupsTable,
  finalProjectEvaluationsTable,
  studentCoursesTable,
  usersTable,
} from '../lib/db';
import { getSessionUser } from '../lib/auth';

// ── GET /api/student/final-project?courseId=X ─────────────────────────────────
// Returns active project content for an enrolled student.
// NEVER returns instructorOnly content or unpublished evaluation data.
app.http('student-final-project', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'student/final-project',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };

      const courseId = req.query.get('courseId') ?? '';
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

      // Verify enrollment (instructors bypass — they can preview)
      if (user.role !== 'instructor') {
        try { await studentCoursesTable().getEntity(user.email, courseId); }
        catch { return { status: 403, jsonBody: { error: 'Not enrolled in this course' } }; }
      }

      // Look up active config for this course
      let config: any = null;
      try {
        for await (const c of finalProjectConfigsTable().listEntities({
          queryOptions: { filter: `PartitionKey eq '${courseId}'` },
        })) {
          if ((c as any).active === 'true') { config = c; break; }
        }
      } catch {}

      // No active config → sidebar should hide the nav item
      if (!config) return { status: 200, jsonBody: { active: false } };

      // Load template
      let template: any = null;
      try { template = await finalProjectTemplatesTable().getEntity('templates', (config as any).templateKey); }
      catch { return { status: 200, jsonBody: { active: false } }; }

      // Find the student's active group
      let myGroup: any = null;
      try {
        for await (const g of finalProjectGroupsTable().listEntities({
          queryOptions: { filter: `PartitionKey eq '${courseId}' and status eq 'active'` },
        })) {
          const members: string[] = JSON.parse((g as any).membersJson ?? '[]');
          if (members.includes(user.email)) { myGroup = g; break; }
        }
      } catch {}

      // Resolve group member display names
      let groupMembers: { name: string }[] = [];
      if (myGroup) {
        const members: string[] = JSON.parse((myGroup as any).membersJson ?? '[]');
        for (const email of members) {
          try {
            const u = await usersTable().getEntity<any>('users', email);
            groupMembers.push({ name: `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || email });
          } catch { groupMembers.push({ name: email }); }
        }
      }

      // Load published evaluation only — never return draft
      let evaluation: { state: string; criterionScores: any; overallFeedback: string; totalScore: number; publishedAt: string } | null = null;
      if (myGroup) {
        try {
          const e = await finalProjectEvaluationsTable().getEntity(courseId, myGroup.rowKey as string) as any;
          if (e.state === 'published') {
            evaluation = {
              state: 'published',
              criterionScores: JSON.parse(e.criterionScoresJson ?? '{}'),
              overallFeedback: e.overallFeedback ?? '',
              totalScore: e.totalScore ?? 0,
              publishedAt: e.publishedAt ?? '',
            };
          }
        } catch { /* no evaluation yet */ }
      }

      // Build student-safe rubric (strip instructorOnly fields if any)
      const rawRubric = JSON.parse((template as any).rubricJson ?? '{}');
      const rubricForStudent = {
        totalPoints: rawRubric.totalPoints,
        criteria: ((rawRubric.criteria ?? []) as any[]).map((c: any) => ({
          key: c.key,
          name: c.name,
          points: c.points,
          description: c.description ?? '',
          fullCredit: c.fullCredit ?? '',
          performanceBands: c.performanceBands ?? [],
          group: c.group ?? '',
          scope: c.scope ?? '',
        })),
      };

      return {
        status: 200,
        jsonBody: {
          active: true,
          templateKey: (template as any).templateKey,
          menuLabel: (template as any).menuLabel ?? 'Final Project',
          name: (template as any).name ?? '',
          summary: (template as any).summary ?? '',
          quickFacts: JSON.parse((template as any).quickFactsJson ?? '[]'),
          studentNavigation: JSON.parse((template as any).studentNavigationJson ?? '[]'),
          studentContent: JSON.parse((template as any).studentContentJson ?? '[]'),
          rubric: rubricForStudent,
          groupRules: JSON.parse((template as any).groupRulesJson ?? '{}'),
          tabs: JSON.parse((template as any).tabsJson ?? '[]'),
          // Project files: metadata only — downloads go through /api/student/final-project/file
          attachments: (() => {
            try {
              return (JSON.parse((config as any)?.attachmentsJson ?? '[]') as any[]).map(a => ({
                fileId: a.fileId, label: a.label, fileName: a.fileName, size: a.size, description: a.description ?? '',
              }));
            } catch { return []; }
          })(),
          // instructorOnly is NEVER included here
          group: myGroup ? {
            groupId: myGroup.rowKey,
            name: (myGroup as any).name,
            members: groupMembers,
          } : null,
          evaluation,
        },
      };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
