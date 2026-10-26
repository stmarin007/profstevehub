import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { v4 as uuidv4 } from 'uuid';
import {
  ensureTables,
  finalProjectConfigsTable,
  finalProjectTemplatesTable,
  finalProjectImportRunsTable,
} from '../lib/db';
import { getSessionUser } from '../lib/auth';

app.http('instructor-final-project-import-commit', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/final-project/import-commit',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
      if (user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      let body: any;
      try { body = await req.json(); } catch {
        return { status: 400, jsonBody: { error: 'Invalid JSON body' } };
      }

      const { templateJson, courseId, mappedGradeItemId, mappedGradeItemName } = body;
      if (!templateJson)       return { status: 400, jsonBody: { error: 'templateJson required' } };
      if (!courseId)           return { status: 400, jsonBody: { error: 'courseId required' } };
      if (!mappedGradeItemId)  return { status: 400, jsonBody: { error: 'mappedGradeItemId required' } };
      if (!templateJson.importKey)       return { status: 400, jsonBody: { error: 'Missing importKey' } };
      if (!templateJson.template?.key)   return { status: 400, jsonBody: { error: 'Missing template.key' } };
      if (!templateJson.template?.rubric) return { status: 400, jsonBody: { error: 'Missing rubric' } };

      const criteriaTotal = ((templateJson.template.rubric.criteria ?? []) as any[])
        .reduce((s: number, c: any) => s + (c.points ?? 0), 0);
      if (criteriaTotal !== 100)
        return { status: 400, jsonBody: { error: `Rubric must total 100 points, got ${criteriaTotal}` } };

      const { importKey } = templateJson;
      const template = templateJson.template;
      const now = new Date().toISOString();

      // Detect create vs update (idempotent by importKey+courseId)
      let action = 'created';
      try {
        await finalProjectConfigsTable().getEntity(courseId, template.key);
        action = 'updated';
      } catch { /* first import */ }

      // Preserve uploaded project files across re-imports
      let existingAttachmentsJson = '[]';
      try {
        const prev = await finalProjectConfigsTable().getEntity<any>(courseId, template.key);
        existingAttachmentsJson = prev.attachmentsJson ?? '[]';
      } catch { /* none */ }

      // Upsert course-scoped config (preserves FinalProjectGroups and FinalProjectEvaluations)
      await finalProjectConfigsTable().upsertEntity({
        attachmentsJson: existingAttachmentsJson,
        partitionKey: courseId,
        rowKey: template.key,
        courseId,
        templateKey: template.key,
        importKey,
        mappedGradeItemId,
        mappedGradeItemName: mappedGradeItemName ?? '',
        active: 'true',
        importedAt: now,
        importedBy: user.email,
        schemaVersion: String(templateJson.schemaVersion ?? ''),
      }, 'Replace');

      // Upsert template content (instructorOnly stored server-side, never sent to students)
      await finalProjectTemplatesTable().upsertEntity({
        partitionKey: 'templates',
        rowKey: template.key,
        templateKey: template.key,
        name: template.name ?? template.key,
        menuLabel: template.menuLabel ?? 'Final Project',
        summary: template.summary ?? '',
        quickFactsJson: JSON.stringify(template.quickFacts ?? []),
        studentNavigationJson: JSON.stringify(template.studentNavigation ?? []),
        studentContentJson: JSON.stringify(template.studentContent ?? []),
        rubricJson: JSON.stringify(template.rubric ?? {}),
        groupRulesJson: JSON.stringify(template.groupRules ?? {}),
        // Optional custom tabs (per-course layout). Empty → legacy fixed layout.
        tabsJson: JSON.stringify(Array.isArray(template.tabs) ? template.tabs : []),
        instructorOnlyJson: JSON.stringify(template.instructorOnly ?? {}),
        importKey,
        schemaVersion: String(templateJson.schemaVersion ?? ''),
        importedAt: now,
      }, 'Replace');

      // Write audit record
      const runId = uuidv4();
      await finalProjectImportRunsTable().createEntity({
        partitionKey: courseId,
        rowKey: runId,
        runId,
        courseId,
        importKey,
        templateKey: template.key,
        action,
        importedBy: user.email,
        importedAt: now,
      });

      return { status: 200, jsonBody: { ok: true, action, templateKey: template.key } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
