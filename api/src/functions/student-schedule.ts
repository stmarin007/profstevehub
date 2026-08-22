import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { getTableClient, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

// GET /api/student/schedule — returns schedule items for all of the student's enrolled courses

app.http('student-schedule', {
  methods: ['GET'],
  route: 'student/schedule',
  authLevel: 'anonymous',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    const session = await getSessionUser(req);
    if (!session) return { status: 401, jsonBody: { error: 'Not authenticated' } };

    await ensureTables();

    // Get enrolled courses
    const coursesClient = getTableClient('StudentCourses');
    const courseIds: string[] = [];
    for await (const e of coursesClient.listEntities({ queryOptions: { filter: `PartitionKey eq '${session.email}'` } })) {
      courseIds.push(e.rowKey as string);
    }
    if (courseIds.length === 0) return { status: 200, jsonBody: [] };

    // Fetch schedule items for each enrolled course
    const schedClient = getTableClient('ScheduleItems');
    const items: object[] = [];
    for (const courseId of courseIds) {
      for await (const e of schedClient.listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
        items.push({
          itemId:           e.rowKey,
          sectionId:        e.partitionKey,
          type:             e['type'],
          title:            e['title'],
          startsAt:         e['startsAt'],
          dueAt:            e['dueAt'] || undefined,
          description:      e['description'] || undefined,
          estimatedMinutes: e['estimatedMinutes'] ? Number(e['estimatedMinutes']) : undefined,
          changeStatus:     e['changeStatus'] || undefined,
        });
      }
    }
    (items as any[]).sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
    return { status: 200, jsonBody: items };
  },
});
