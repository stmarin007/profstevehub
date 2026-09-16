import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { ensureTables, labAssignmentAuditTable } from '../lib/db';
import { getSessionUser } from '../lib/auth';

app.http('instructor-labs-audit', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'instructor/labs/audit',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
      if (user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      const courseId = req.query.get('courseId') ?? '';
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

      const limitParam = req.query.get('limit');
      const limit = limitParam ? Math.min(parseInt(limitParam, 10) || 50, 500) : 50;

      const events: any[] = [];
      for await (const e of labAssignmentAuditTable().listEntities({
        queryOptions: { filter: `PartitionKey eq '${courseId}'` },
      })) {
        events.push({
          rowKey: e.rowKey,
          action: (e as any).action ?? '',
          studentEmail: (e as any).studentEmail ?? '',
          byEmail: (e as any).byEmail ?? '',
          detail: (e as any).detail ?? '',
          fromPodKey: (e as any).fromPodKey ?? null,
          toPodKey: (e as any).toPodKey ?? null,
          fromRoleKey: (e as any).fromRoleKey ?? null,
          toRoleKey: (e as any).toRoleKey ?? null,
          fromDeviceKey: (e as any).fromDeviceKey ?? null,
          toDeviceKey: (e as any).toDeviceKey ?? null,
        });
        if (events.length >= limit) break;
      }

      // Events are already in descending order due to inverted timestamp RowKey
      return { status: 200, jsonBody: { events } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
