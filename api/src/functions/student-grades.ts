import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { studentGradesTable, rubricsTable, studentCoursesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

interface RubricCategory { id: string; name: string; weight: number; description?: string; }

const DEFAULT_RUBRICS: Record<string, RubricCategory[]> = {
  'sec-cy1-f26': [
    { id: 'cat-cy-1', name: 'Quizzes',                  weight: 14 },
    { id: 'cat-cy-2', name: 'Labs',                     weight: 26 },
    { id: 'cat-cy-3', name: 'Scenario Assignments',     weight: 10 },
    { id: 'cat-cy-4', name: 'Discussions',              weight: 10 },
    { id: 'cat-cy-5', name: 'Final Project/Final Exam', weight: 40 },
  ],
  'sec-ns1-f26': [
    { id: 'cat-ns-1', name: 'Discussion Questions',       weight: 10 },
    { id: 'cat-ns-2', name: 'Labs',                       weight: 15 },
    { id: 'cat-ns-3', name: 'Quiz',                       weight: 25 },
    { id: 'cat-ns-4', name: 'Assignments - Mid Term',     weight: 14 },
    { id: 'cat-ns-5', name: 'Final Exam - Final Project', weight: 36 },
  ],
};

const COURSE_NAMES: Record<string, string> = {
  'sec-cy1-f26': 'CYBR 4310 — Penetration Testing',
  'sec-ns1-f26': 'ITSY 2301 — Firewalls and Network Security',
};

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user) return { status: 401, jsonBody: { error: 'Not authenticated' } };

    const email = user.email;

    // Get enrolled courses
    const courseIds: string[] = [];
    for await (const sc of studentCoursesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${email}'` } })) {
      courseIds.push(sc.rowKey as string);
    }

    const result = [];
    for (const courseId of courseIds) {
      // Get rubric
      let rubric: RubricCategory[] = DEFAULT_RUBRICS[courseId] ?? [];
      try {
        const re = await rubricsTable().getEntity<{ categoriesJson: string }>('rubrics', courseId);
        rubric = JSON.parse(re.categoriesJson);
      } catch { /* use default */ }

      // Get grade entries for this student + course
      const grades: Record<string, { points: number; maxPoints: number; feedback: string; gradedAt: string }> = {};
      for await (const g of studentGradesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${email}' and RowKey ge '${courseId}:' and RowKey lt '${courseId};'` } })) {
        const categoryId = (g.rowKey as string).substring(courseId.length + 1);
        grades[categoryId] = {
          points: (g as any).points ?? 0,
          maxPoints: (g as any).maxPoints ?? 0,
          feedback: (g as any).feedback ?? '',
          gradedAt: (g as any).gradedAt ?? '',
        };
      }

      result.push({ courseId, courseName: COURSE_NAMES[courseId] ?? courseId, rubric, grades });
    }

    return { status: 200, jsonBody: { courses: result } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('student-grades', { methods: ['GET'], authLevel: 'anonymous', route: 'student/grades', handler });
