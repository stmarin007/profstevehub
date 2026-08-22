import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { getTableClient, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

// GET /api/student/points — returns point events for the current student
// across all of their enrolled courses

app.http('student-points', {
  methods: ['GET'],
  route: 'student/points',
  authLevel: 'anonymous',
  handler: async (req: HttpRequest, ctx: InvocationContext): Promise<HttpResponseInit> => {
    const session = await getSessionUser(req);
    if (!session) return { status: 401, jsonBody: { error: 'Not authenticated' } };

    await ensureTables();

    // Get all enrolled courses for this student
    const coursesClient = getTableClient('StudentCourses');
    const courseIds: string[] = [];
    for await (const entity of coursesClient.listEntities({
      queryOptions: { filter: `PartitionKey eq '${session.email}'` }
    })) {
      courseIds.push(entity.rowKey as string);
    }

    if (courseIds.length === 0) {
      return { status: 200, jsonBody: [] };
    }

    // Fetch points for each enrolled course filtered to this student
    const pointsClient = getTableClient('PointEvents');
    const events: object[] = [];

    for (const courseId of courseIds) {
      const filter = `PartitionKey eq '${courseId}' and studentUsername eq '${session.username}'`;
      for await (const entity of pointsClient.listEntities({ queryOptions: { filter } })) {
        events.push({
          id:              entity.rowKey,
          sectionId:       entity.partitionKey,
          studentUsername: entity['studentUsername'],
          category:        entity['category'],
          label:           entity['label'],
          points:          Number(entity['points']),
          note:            entity['note'] ?? null,
          awardedAt:       entity['awardedAt'],
        });
      }
    }

    // Sort newest first
    (events as any[]).sort((a: any, b: any) =>
      new Date(b.awardedAt).getTime() - new Date(a.awardedAt).getTime()
    );

    return { status: 200, jsonBody: events };
  },
});
