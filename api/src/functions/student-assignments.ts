import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { assignmentsTable, assignmentSubmissionsTable, studentCoursesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { isAfter } from '../lib/time';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    try { await ensureTables(); } catch {}
    const user = await getSessionUser(req);
    if (!user) return { status: 401, jsonBody: { error: 'Not authenticated' } };

    const email = user.email;

    // Get enrolled courses
    const courseIds: string[] = [];
    for await (const sc of studentCoursesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${email}'` } })) {
      courseIds.push(sc.rowKey as string);
    }

    // For each course, get published assignments
    const result: any[] = [];
    for (const courseId of courseIds) {
      const assignments: any[] = [];
      for await (const a of assignmentsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
        if (!(a as any).published) continue;

        // Get student's submission for this assignment
        let submission: any = null;
        try {
          const sub = await assignmentSubmissionsTable().getEntity<any>(a.rowKey as string, email);
          const dueDate = (a as any).dueDate;
          const submittedAt = sub.submittedAt;
          const isLate = dueDate && submittedAt ? isAfter(submittedAt, dueDate) : false;
          submission = {
            submitted: true,
            isLate,
            textContent: sub.textContent ?? null,
            fileUrl: sub.fileUrl ?? null,
            fileName: sub.fileName ?? null,
            submittedAt: sub.submittedAt ?? null,
            points: sub.points ?? null,
            maxPoints: sub.maxPoints ?? 0,
            feedback: sub.feedback ?? '',
            status: sub.status ?? 'submitted',
            submittedViaCanvas: sub.submittedViaCanvas ?? false,
          };
        } catch { /* no submission */ }

        assignments.push({
          id: a.rowKey,
          courseId,
          categoryId: (a as any).categoryId,
          categoryName: (a as any).categoryName,
          title: (a as any).title,
          description: (a as any).description ?? '',
          dueDate: (a as any).dueDate ?? '',
          maxPoints: (a as any).maxPoints ?? 0,
          allowTextSubmission: (a as any).allowTextSubmission ?? true,
          allowFileSubmission: (a as any).allowFileSubmission ?? true,
          quizId: (a as any).quizId ?? null,
          labUrl: (a as any).labUrl ?? null,
          instructionsFileUrl: (a as any).instructionsFileUrl ?? null,
          instructionsFileName: (a as any).instructionsFileName ?? null,
          submission,
        });
      }
      assignments.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      result.push({ courseId, assignments });
    }

    return { status: 200, jsonBody: { courses: result } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('student-assignments', { methods: ['GET'], authLevel: 'anonymous', route: 'student/assignments', handler });
