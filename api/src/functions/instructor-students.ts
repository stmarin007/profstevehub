import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { studentCoursesTable, usersTable } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import type { StudentCourse, User } from '../lib/types';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  const user = await getSessionUser(req);
  if (!user || user.role !== 'instructor') {
    return { status: 403, jsonBody: { error: 'Instructor access required' } };
  }

  const courseId = new URL(req.url).searchParams.get('courseId') ?? undefined;

  const enrollments: StudentCourse[] = [];
  for await (const entity of studentCoursesTable().listEntities<StudentCourse>({
    queryOptions: courseId ? { filter: `RowKey eq '${courseId}'` } : undefined,
  })) {
    enrollments.push(entity);
  }

  const students = await Promise.all(
    enrollments.map(async (e) => {
      try {
        const u = await usersTable().getEntity<User>('users', e.partitionKey);
        return {
          email: u.rowKey,
          username: u.username,
          firstName: u.firstName,
          lastName: u.lastName,
          mustChangePassword: u.mustChangePassword ?? false,
          courseId: e.rowKey,
          courseName: e.courseName,
          enrolledAt: e.enrolledAt,
          status: (e as any).status === 'dropped' ? 'dropped' : 'active',
          droppedAt: (e as any).droppedAt ?? '',
          lastAttendanceDate: (e as any).lastAttendanceDate ?? '',
        };
      } catch { return null; }
    })
  );

  return { status: 200, jsonBody: students.filter(Boolean) };
}

app.http('instructor-students', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'instructor/students',
  handler,
});
