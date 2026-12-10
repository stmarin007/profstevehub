import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { assignmentSubmissionsTable, studentCoursesTable, usersTable } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { isAfter } from '../lib/time';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const assignmentId = req.query.get('assignmentId') ?? '';
    const courseId = req.query.get('courseId') ?? '';
    if (!assignmentId || !courseId) return { status: 400, jsonBody: { error: 'assignmentId and courseId required' } };

    // Get all enrolled students for this course
    const enrolledEmails: string[] = [];
    for await (const e of studentCoursesTable().listEntities()) {
      if ((e.rowKey as string) === courseId && (e as any).status !== 'dropped') enrolledEmails.push(e.partitionKey as string);
    }

    // Get all submissions for this assignment (PK = assignmentId)
    const submissionsMap: Record<string, any> = {};
    try {
      for await (const s of assignmentSubmissionsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${assignmentId}'` } })) {
        submissionsMap[s.rowKey as string] = s;
      }
    } catch {}

    // Merge: every enrolled student appears, submission or not
    const results = await Promise.all(enrolledEmails.map(async (email) => {
      let firstName = email, lastName = '';
      try {
        const u = await usersTable().getEntity<any>('users', email);
        firstName = u.firstName ?? email;
        lastName = u.lastName ?? '';
      } catch {}

      const sub = submissionsMap[email];
      const isLate = sub && (sub as any).submittedAt && (sub as any).dueDate
        ? isAfter((sub as any).submittedAt, (sub as any).dueDate)
        : false;

      return {
        email, firstName, lastName,
        submitted: !!sub,
        isLate,
        textContent: (sub as any)?.textContent ?? null,
        fileUrl: (sub as any)?.fileUrl ?? null,
        fileName: (sub as any)?.fileName ?? null,
        submittedAt: (sub as any)?.submittedAt ?? null,
        points: (sub as any)?.points ?? null,
        maxPoints: (sub as any)?.maxPoints ?? 0,
        feedback: (sub as any)?.feedback ?? '',
        status: (sub as any)?.status ?? 'not_submitted',
        submittedViaCanvas: (sub as any)?.submittedViaCanvas ?? false,
      };
    }));

    results.sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName));
    return { status: 200, jsonBody: { submissions: results } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-assignment-submissions', { methods: ['GET'], authLevel: 'anonymous', route: 'instructor/assignment-submissions', handler });
