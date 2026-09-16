import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { ensureTables, labTemplatesTable } from '../lib/db';
import { getSessionUser } from '../lib/auth';

app.http('instructor-labs-templates', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'instructor/labs/templates',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
      if (user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      const courseId = req.query.get('courseId') ?? '';

      const templates: any[] = [];
      for await (const t of labTemplatesTable().listEntities({
        queryOptions: { filter: `PartitionKey eq 'templates'` },
      })) {
        // Optional courseId filter
        if (courseId && (t as any).courseId !== courseId) continue;

        templates.push({
          templateKey: t.rowKey,
          name: (t as any).name ?? '',
          status: (t as any).status ?? 'active',
          importKey: (t as any).importKey ?? '',
          schemaVersion: (t as any).schemaVersion ?? '',
          courseId: (t as any).courseId ?? '',
          importedAt: (t as any).importedAt ?? '',
          roles: (() => { try { return JSON.parse((t as any).rolesJson ?? '[]'); } catch { return []; } })(),
        });
      }

      templates.sort((a, b) => a.name.localeCompare(b.name));
      return { status: 200, jsonBody: { templates } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
