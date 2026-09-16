import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { ensureTables, labPodsV2Table } from '../lib/db';
import { getSessionUser } from '../lib/auth';

app.http('instructor-labs-upload-topology', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/labs/upload-topology',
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

      const { templateKey, podKey, imageUrl } = body;
      if (!templateKey) return { status: 400, jsonBody: { error: 'templateKey required' } };
      if (!podKey) return { status: 400, jsonBody: { error: 'podKey required' } };
      if (!imageUrl) return { status: 400, jsonBody: { error: 'imageUrl required' } };

      // Verify pod exists
      try {
        await labPodsV2Table().getEntity(templateKey, podKey);
      } catch {
        return { status: 404, jsonBody: { error: 'Pod not found' } };
      }

      await labPodsV2Table().upsertEntity({
        partitionKey: templateKey,
        rowKey: podKey,
        topologyImageUrl: imageUrl,
        topologyStatus: 'ready',
      }, 'Merge');

      return { status: 200, jsonBody: { success: true, topologyImageUrl: imageUrl, topologyStatus: 'ready' } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
