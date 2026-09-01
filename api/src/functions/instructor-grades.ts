import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { studentGradesTable, studentCoursesTable, usersTable, assignmentsTable, assignmentSubmissionsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

// Compute assignment-based grades for a student's category.
// Returns null if no published assignments exist for that category (use manual fallback).
async function computeCategoryFromAssignments(
  email: string, courseId: string, categoryId: string
): Promise<{ points: number; maxPoints: number } | null> {
  const catAssignments: { id: string; maxPoints: number }[] = [];
  for await (const a of assignmentsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
    if ((a as any).categoryId === categoryId && (a as any).published) {
      catAssignments.push({ id: a.rowKey as string, maxPoints: (a as any).maxPoints ?? 0 });
    }
  }
  if (catAssignments.length === 0) return null;

  let earned = 0, total = 0;
  for (const asgn of catAssignments) {
    total += asgn.maxPoints;
    try {
      const sub = await assignmentSubmissionsTable().getEntity<any>(asgn.id, email);
      if (sub.status === 'graded' && sub.points != null) earned += Number(sub.points);
    } catch {}
  }
  return { points: earned, maxPoints: total };
}

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    try { await ensureTables(); } catch (e) { console.error('[instructor-grades] ensureTables:', e); }

    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const courseId = req.query.get('courseId') ?? '';
    if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

    // Get enrolled students (full scan, filter in code — same pattern as instructor-students)
    const enrolledEmails: string[] = [];
    for await (const entity of studentCoursesTable().listEntities()) {
      if ((entity.rowKey as string) === courseId) enrolledEmails.push(entity.partitionKey as string);
    }
    console.log(`[instructor-grades] courseId=${courseId} enrolled=${enrolledEmails.length}`);

    // Build student map
    const studentMap: Record<string, { email: string; firstName: string; lastName: string; username: string; grades: Record<string, { points: number; maxPoints: number }> }> = {};
    for (const email of enrolledEmails) {
      try {
        const u = await usersTable().getEntity<any>('users', email);
        studentMap[email] = { email, firstName: u.firstName ?? '', lastName: u.lastName ?? '', username: u.username ?? '', grades: {} };
      } catch {
        studentMap[email] = { email, firstName: email, lastName: '', username: '', grades: {} };
      }
    }

    // Get rubric category IDs for this course
    const categoryIds = new Set<string>();
    for await (const a of assignmentsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      if ((a as any).published && (a as any).categoryId) categoryIds.add((a as any).categoryId as string);
    }
    // Also check manual grades for any other categories
    try {
      for await (const g of studentGradesTable().listEntities({ queryOptions: { filter: `RowKey ge '${courseId}:' and RowKey lt '${courseId};'` } })) {
        const rk = g.rowKey as string;
        categoryIds.add(rk.substring(courseId.length + 1));
      }
    } catch {}

    // For each student, compute grades per category
    for (const email of enrolledEmails) {
      // First: assignment-based grades
      const assignmentGrades: Record<string, { points: number; maxPoints: number }> = {};
      const assignmentCategoryIds = new Set<string>();
      for await (const a of assignmentsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
        if ((a as any).published) assignmentCategoryIds.add((a as any).categoryId as string);
      }

      for (const catId of assignmentCategoryIds) {
        const result = await computeCategoryFromAssignments(email, courseId, catId);
        if (result) assignmentGrades[catId] = result;
      }

      // Second: manual grade fallback for categories with no assignments
      try {
        for await (const g of studentGradesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${email}' and RowKey ge '${courseId}:' and RowKey lt '${courseId};'` } })) {
          const catId = (g.rowKey as string).substring(courseId.length + 1);
          if (!assignmentGrades[catId]) {
            assignmentGrades[catId] = { points: (g as any).points ?? 0, maxPoints: (g as any).maxPoints ?? 0 };
          }
        }
      } catch {}

      if (studentMap[email]) studentMap[email].grades = assignmentGrades;
    }

    return { status: 200, jsonBody: { students: Object.values(studentMap) } };
  } catch (e: any) {
    console.error('[instructor-grades] fatal:', e);
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-grades', { methods: ['GET'], authLevel: 'anonymous', route: 'instructor/grades', handler });
