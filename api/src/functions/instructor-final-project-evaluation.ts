import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import {
  ensureTables,
  finalProjectEvaluationsTable,
  finalProjectGroupsTable,
  finalProjectConfigsTable,
  finalProjectTemplatesTable,
  studentGradesTable,
} from '../lib/db';
import { getSessionUser } from '../lib/auth';

// ── GET /api/instructor/final-project/evaluation?courseId=X&groupId=Y ─────────
app.http('instructor-final-project-evaluation-get', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'instructor/final-project/evaluation',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      const courseId = req.query.get('courseId') ?? '';
      const groupId  = req.query.get('groupId')  ?? '';
      if (!courseId || !groupId) return { status: 400, jsonBody: { error: 'courseId and groupId required' } };

      try {
        const e = await finalProjectEvaluationsTable().getEntity(courseId, groupId) as any;
        return {
          status: 200,
          jsonBody: {
            groupId,
            state: e.state ?? 'draft',
            criterionScores: JSON.parse(e.criterionScoresJson ?? '{}'),
            overallFeedback: e.overallFeedback ?? '',
            totalScore: e.totalScore ?? 0,
            gradedBy: e.gradedBy ?? '',
            gradedAt: e.gradedAt ?? '',
            publishedAt: e.publishedAt ?? '',
            publishedBy: e.publishedBy ?? '',
          },
        };
      } catch {
        return {
          status: 200,
          jsonBody: { groupId, state: 'draft', criterionScores: {}, overallFeedback: '', totalScore: 0 },
        };
      }
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});

// ── POST /api/instructor/final-project/evaluation/save-draft ──────────────────
app.http('instructor-final-project-evaluation-draft', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/final-project/evaluation/save-draft',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      const body = await req.json() as {
        courseId?: string;
        groupId?: string;
        criterionScores?: Record<string, { score: number; feedback: string }>;
        overallFeedback?: string;
      };
      const { courseId, groupId, criterionScores = {}, overallFeedback = '' } = body;
      if (!courseId || !groupId) return { status: 400, jsonBody: { error: 'courseId and groupId required' } };

      // Verify group exists
      try { await finalProjectGroupsTable().getEntity(courseId, groupId); }
      catch { return { status: 404, jsonBody: { error: 'Group not found' } }; }

      // Load rubric for bounds validation and total calculation
      let rubricCriteria: any[] = [];
      try {
        for await (const config of finalProjectConfigsTable().listEntities({
          queryOptions: { filter: `PartitionKey eq '${courseId}'` },
        })) {
          const tpl = await finalProjectTemplatesTable().getEntity('templates', (config as any).templateKey) as any;
          const rubric = JSON.parse(tpl.rubricJson ?? '{}');
          rubricCriteria = rubric.criteria ?? [];
          break;
        }
      } catch { /* proceed — bounds check best-effort */ }

      for (const c of rubricCriteria) {
        const entry = criterionScores[c.key];
        if (entry !== undefined && (entry.score < 0 || entry.score > c.points))
          return { status: 400, jsonBody: { error: `Score for '${c.name}' must be 0–${c.points}` } };
      }

      const totalScore = rubricCriteria.reduce((s: number, c: any) => {
        return s + (criterionScores[c.key]?.score ?? 0);
      }, 0);

      // Load existing to preserve publish state
      let existing: any = null;
      try { existing = await finalProjectEvaluationsTable().getEntity(courseId, groupId); } catch {}

      const now = new Date().toISOString();
      await finalProjectEvaluationsTable().upsertEntity({
        partitionKey: courseId,
        rowKey: groupId,
        groupId,
        courseId,
        criterionScoresJson: JSON.stringify(criterionScores),
        overallFeedback,
        totalScore,
        // Preserve published state — draft save doesn't flip a published eval back to draft
        state: existing?.state === 'published' ? 'published' : 'draft',
        gradedBy: user.email,
        gradedAt: now,
        publishedAt: existing?.publishedAt ?? '',
        publishedBy: existing?.publishedBy ?? '',
      }, 'Replace');

      return { status: 200, jsonBody: { ok: true, totalScore } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});

// ── POST /api/instructor/final-project/evaluation/publish ─────────────────────
app.http('instructor-final-project-evaluation-publish', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/final-project/evaluation/publish',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      const body = await req.json() as { courseId?: string; groupId?: string };
      const { courseId, groupId } = body;
      if (!courseId || !groupId) return { status: 400, jsonBody: { error: 'courseId and groupId required' } };

      // Load group
      let group: any;
      try { group = await finalProjectGroupsTable().getEntity(courseId, groupId); }
      catch { return { status: 404, jsonBody: { error: 'Group not found' } }; }
      const members: string[] = JSON.parse((group as any).membersJson ?? '[]');

      // Load evaluation
      let evaluation: any;
      try { evaluation = await finalProjectEvaluationsTable().getEntity(courseId, groupId); }
      catch { return { status: 400, jsonBody: { error: 'No evaluation found — save a draft first' } }; }

      const totalScore: number = evaluation.totalScore ?? 0;
      const overallFeedback: string = evaluation.overallFeedback ?? '';

      // Get mapped grade item from config (server-side — client cannot override)
      let mappedGradeItemId = '';
      try {
        for await (const config of finalProjectConfigsTable().listEntities({
          queryOptions: { filter: `PartitionKey eq '${courseId}'` },
        })) {
          mappedGradeItemId = (config as any).mappedGradeItemId ?? '';
          break;
        }
      } catch {}
      if (!mappedGradeItemId)
        return { status: 400, jsonBody: { error: 'No mapped grade item configured — re-import the template' } };

      // Write grade to each active group member (same pattern as instructor-set-grade)
      const now = new Date().toISOString();
      const failures: string[] = [];
      for (const email of members) {
        try {
          await studentGradesTable().upsertEntity({
            partitionKey: email,
            rowKey: `${courseId}:${mappedGradeItemId}`,
            courseId,
            categoryId: mappedGradeItemId,
            points: totalScore,
            maxPoints: 100,
            feedback: overallFeedback,
            gradedAt: now,
            gradedBy: user.email,
          }, 'Replace');
        } catch (err: any) {
          failures.push(email);
          console.error(`[final-project] Failed to write grade for ${email}:`, err?.message);
        }
      }

      // Update evaluation to published
      await finalProjectEvaluationsTable().upsertEntity({
        ...evaluation,
        state: 'published',
        publishedAt: now,
        publishedBy: user.email,
      }, 'Replace');

      return {
        status: 200,
        jsonBody: {
          ok: true,
          membersUpdated: members.length - failures.length,
          ...(failures.length > 0 ? { gradeFailures: failures.length } : {}),
        },
      };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});

// ── POST /api/instructor/final-project/evaluation/unpublish ───────────────────
app.http('instructor-final-project-evaluation-unpublish', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/final-project/evaluation/unpublish',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      const body = await req.json() as { courseId?: string; groupId?: string };
      const { courseId, groupId } = body;
      if (!courseId || !groupId) return { status: 400, jsonBody: { error: 'courseId and groupId required' } };

      let evaluation: any;
      try { evaluation = await finalProjectEvaluationsTable().getEntity(courseId, groupId); }
      catch { return { status: 404, jsonBody: { error: 'No evaluation found' } }; }

      await finalProjectEvaluationsTable().upsertEntity({
        ...evaluation,
        state: 'draft',
      }, 'Replace');

      return {
        status: 200,
        jsonBody: { ok: true, note: 'Evaluation set to draft. StudentGrades not reverted. Republish to update grades.' },
      };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
