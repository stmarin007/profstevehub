import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { studentCoursesTable, usersTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const courseId = req.query.get('courseId') ?? '';
    if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

    const students: { email: string; firstName: string; lastName: string }[] = [];

    for await (const sc of studentCoursesTable().listEntities({
      queryOptions: { filter: `RowKey eq '${courseId}'` },
    })) {
      if ((sc as any).status === 'dropped') continue; // dropped students are excluded
      const email = sc.partitionKey as string;
      let firstName = email, lastName = '';
      try {
        const u = await usersTable().getEntity<any>('users', email);
        firstName = u.firstName ?? email;
        lastName = u.lastName ?? '';
      } catch {}
      students.push({ email, firstName, lastName });
    }

    students.sort((a, b) => a.firstName.localeCompare(b.firstName));
    return { status: 200, jsonBody: { students } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-enrolled-students', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'instructor/enrolled-students',
  handler,
});
