import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

app.http('instructor-final-project-import-validate', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/final-project/import-validate',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
      if (user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      let body: any;
      try { body = await req.json(); } catch {
        return { status: 400, jsonBody: { valid: false, errors: ['Invalid JSON body'] } };
      }

      const errors: string[] = [];
      const warnings: string[] = [];

      if (!body.schemaVersion)       errors.push('Missing schemaVersion');
      if (!body.importKey)           errors.push('Missing importKey');
      if (!body.courseAssociation)   errors.push('Missing courseAssociation');
      if (!body.gradebookIntegration) errors.push('Missing gradebookIntegration');
      if (!body.template)            errors.push('Missing template');
      if (errors.length > 0) return { status: 400, jsonBody: { valid: false, errors, warnings } };

      const { template, gradebookIntegration } = body;

      if (body.courseAssociation.createCourse === true)
        errors.push('courseAssociation.createCourse must be false');
      if (body.courseAssociation.renameExistingCourse === true)
        errors.push('courseAssociation.renameExistingCourse must be false');
      if (gradebookIntegration.createGradeItem === true)
        errors.push('gradebookIntegration.createGradeItem must be false');
      if (gradebookIntegration.replaceGradeItem === true)
        errors.push('gradebookIntegration.replaceGradeItem must be false');

      if (!template.key)           errors.push('Missing template.key');
      if (!template.rubric)        errors.push('Missing template.rubric');
      if (!template.studentContent) errors.push('Missing template.studentContent');
      if (!template.name)          warnings.push('Missing template.name');

      if (Array.isArray(template.groupAssignments) && template.groupAssignments.length > 0)
        errors.push('groupAssignments must be empty — groups are created manually after import');

      if (errors.length > 0) return { status: 400, jsonBody: { valid: false, errors, warnings } };

      const rubric = template.rubric;
      if (rubric.totalPoints !== 100)
        errors.push(`rubric.totalPoints must be 100, got ${rubric.totalPoints}`);

      if (!Array.isArray(rubric.criteria) || rubric.criteria.length === 0) {
        errors.push('rubric.criteria must be a non-empty array');
      } else {
        const criteriaTotal = (rubric.criteria as any[]).reduce((s: number, c: any) => s + (c.points ?? 0), 0);
        if (criteriaTotal !== 100)
          errors.push(`Rubric criteria sum to ${criteriaTotal}, must equal 100`);
        for (const c of rubric.criteria as any[]) {
          if (!c.key)  errors.push('A criterion is missing its key');
          if (!c.name) warnings.push(`Criterion '${c.key ?? '?'}' missing name`);
          if (c.points == null || c.points <= 0)
            errors.push(`Criterion '${c.key ?? '?'}' must have points > 0`);
        }
      }

      // Optional custom tabs: every section's "tab" must point at a declared tab
      if (Array.isArray(template.tabs) && template.tabs.length > 0) {
        const tabKeys = new Set((template.tabs as any[]).map((t: any) => t?.key));
        const builtIn = new Set(['overview', 'rubric']);
        for (const s of (template.studentContent ?? []) as any[]) {
          const t = s?.tab ?? (s?.key === 'overview' ? 'overview' : undefined);
          if (!t) warnings.push(`Section '${s?.key ?? '?'}' has no "tab" and will not be shown`);
          else if (!tabKeys.has(t) && !builtIn.has(t)) errors.push(`Section '${s?.key ?? '?'}' points to unknown tab '${t}'`);
        }
      }

      if (errors.length > 0) return { status: 400, jsonBody: { valid: false, errors, warnings } };

      const preview = {
        importKey: body.importKey,
        schemaVersion: String(body.schemaVersion),
        templateKey: template.key,
        templateName: template.name ?? template.key,
        menuLabel: template.menuLabel ?? 'Final Project',
        suggestedGradeItemName: gradebookIntegration.suggestedExistingItemName ?? '',
        rubricTotal: rubric.totalPoints,
        criteriaCount: (rubric.criteria as any[]).length,
        criteria: (rubric.criteria as any[]).map((c: any) => ({ name: c.name, points: c.points })),
        contentSections: ((template.studentContent ?? []) as any[]).map((s: any) => s.title ?? s.key),
        tabs: Array.isArray(template.tabs) ? (template.tabs as any[]).map((t: any) => t.label ?? t.key) : [],
        groupRules: template.groupRules ?? {},
        submissionLocation: template.submissionLocation ?? 'Canvas',
      };

      return { status: 200, jsonBody: { valid: true, errors: [], warnings, preview } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
