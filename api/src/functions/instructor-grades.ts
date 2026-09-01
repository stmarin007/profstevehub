import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { studentGradesTable, studentCoursesTable, usersTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    // Wrap ensureTables so a table-creation failure doesn't kill the endpoint
    try { await ensureTables(); } catch (tableErr) {
      console.error('[instructor-grades] ensureTables non-fatal:', tableErr);
    }

    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const courseId = req.query.get('courseId') ?? '';
    if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

    // Fetch ALL StudentCourses and filter by courseId in code
    // (avoids unreliable RowKey-only table scans in Azure Table Storage)
    const enrolledEmails: string[] = [];
    for await (const entity of studentCoursesTable().listEntities()) {
      if ((entity.rowKey as string) === courseId) {
        enrolledEmails.push(entity.partitionKey as string);
      }
    }

    console.log(`[instructor-grades] courseId=${courseId} enrolled=${enrolledEmails.length}`);

    // Build student map with names
    const studentMap: Record<string, {
      email: string; firstName: string; lastName: string; username: string;
      grades: Record<string, { points: number; maxPoints: number; feedback: string; gradedAt: string }>;
    }> = {};

    for (const email of enrolledEmails) {
      try {
        const u = await usersTable().getEntity<{ firstName: string; lastName: string; username: string }>('users', email);
        studentMap[email] = { email, firstName: u.firstName ?? '', lastName: u.lastName ?? '', username: u.username ?? '', grades: {} };
      } catch {
        studentMap[email] = { email, firstName: email, lastName: '', username: '', grades: {} };
      }
    }

    // Fetch all grade entries for this course — RK format is `{courseId}:{categoryId}`
    try {
      const grades = studentGradesTable();
      for await (const g of grades.listEntities({
        queryOptions: { filter: `RowKey ge '${courseId}:' and RowKey lt '${courseId};'` },
      })) {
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
    } catch (gradeErr) {
      // Grade table might not exist yet — return students with empty grades
      console.error('[instructor-grades] grade lookup non-fatal:', gradeErr);
    }

    return { status: 200, jsonBody: { students: Object.values(studentMap) } };
  } catch (e: any) {
    console.error('[instructor-grades] fatal:', e);
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-grades', { methods: ['GET'], authLevel: 'anonymous', route: 'instructor/grades', handler });
