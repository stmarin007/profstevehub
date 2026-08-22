import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { getTableClient, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

// GET /api/student/announcements — returns announcements for all of the student's enrolled courses

app.http('student-announcements', {
  methods: ['GET'],
  route: 'student/announcements',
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

    // Fetch announcements for each enrolled course
    const annClient = getTableClient('Announcements');
    const items: object[] = [];
    for (const courseId of courseIds) {
      for await (const e of annClient.listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
        // Only show announcements that have passed their publishAt time
        if (new Date(e['publishAt'] as string) <= new Date()) {
          items.push({
            id:         e.rowKey,
            sectionId:  e.partitionKey,
            title:      e['title'],
            body:       e['body'],
            importance: e['importance'],
            publishAt:  e['publishAt'],
          });
        }
      }
    }
    (items as any[]).sort((a, b) => new Date(b.publishAt).getTime() - new Date(a.publishAt).getTime());
    return { status: 200, jsonBody: items };
  },
});
