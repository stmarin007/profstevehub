import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { studentGradesTable, studentCoursesTable, usersTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const courseId = req.query.get('courseId') ?? '';
    if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

    // Get all enrolled students for this course
    const enrolledEmails: string[] = [];
    const courses = studentCoursesTable();
    for await (const entity of courses.listEntities({ queryOptions: { filter: `RowKey eq '${courseId}'` } })) {
      enrolledEmails.push(entity.partitionKey as string);
    }

    // Build student map with names
    const studentMap: Record<string, { email: string; firstName: string; lastName: string; username: string; grades: Record<string, { points: number; maxPoints: number; feedback: string; gradedAt: string }> }> = {};
    for (const email of enrolledEmails) {
      try {
        const u = await usersTable().getEntity<{ firstName: string; lastName: string; username: string }>('users', email);
        studentMap[email] = { email, firstName: u.firstName ?? '', lastName: u.lastName ?? '', username: u.username ?? '', grades: {} };
      } catch {
        studentMap[email] = { email, firstName: email, lastName: '', username: '', grades: {} };
      }
    }

    // Fetch all grade entries for this courseId (RK starts with courseId:)
    const grades = studentGradesTable();
    for await (const g of grades.listEntities({ queryOptions: { filter: `RowKey ge '${courseId}:' and RowKey lt '${courseId};'` } })) {
      const email = g.partitionKey as string;
      const rowKey = g.rowKey as string;
      const categoryId = rowKey.substring(courseId.length + 1);
      if (studentMap[email]) {
        studentMap[email].grades[categoryId] = {
          points: (g as any).points ?? 0,
          maxPoints: (g as any).maxPoints ?? 0,
          feedback: (g as any).feedback ?? '',
          gradedAt: (g as any).gradedAt ?? '',
        };
      }
    }

    return { status: 200, jsonBody: { students: Object.values(studentMap) } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-grades', { methods: ['GET'], authLevel: 'anonymous', route: 'instructor/grades', handler });
