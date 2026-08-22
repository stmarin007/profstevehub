import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { studentCoursesTable } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import type { StudentCourse } from '../lib/types';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  const user = await getSessionUser(req);
  if (!user) return { status: 401, jsonBody: { error: 'Not authenticated' } };

  const courses: StudentCourse[] = [];
  for await (const entity of studentCoursesTable().listEntities<StudentCourse>({
    queryOptions: { filter: `PartitionKey eq '${user.email}'` },
  })) {
    courses.push(entity);
  }

  return {
    status: 200,
    jsonBody: courses.map((c) => ({
      courseId: c.rowKey,
      courseName: c.courseName,
      enrolledAt: c.enrolledAt,
    })),
  };
}

app.http('student-courses', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'student/courses',
  handler,
});
