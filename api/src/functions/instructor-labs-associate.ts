import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { ensureTables, labTemplatesTable } from '../lib/db';
import { getSessionUser } from '../lib/auth';

app.http('instructor-labs-associate', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/labs/associate',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
      if (user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      let body: any;
      try {
        body = await req.json();
      } catch {
        return { status: 400, jsonBody: { error: 'Invalid JSON body' } };
      }

      const { templateKey, courseId } = body;
      if (!templateKey) return { status: 400, jsonBody: { error: 'templateKey required' } };
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

      // Verify template exists
      try {
        await labTemplatesTable().getEntity('templates', templateKey);
      } catch {
        return { status: 404, jsonBody: { error: 'Template not found' } };
      }

      // Update courseId via Merge upsert (leaves all other fields intact)
      await labTemplatesTable().upsertEntity({
        partitionKey: 'templates',
        rowKey: templateKey,
        courseId,
      }, 'Merge');

      return { status: 200, jsonBody: { success: true, templateKey, courseId } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
