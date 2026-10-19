import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { rubricsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

interface RubricCategory {
  id: string;
  name: string;
  weight: number;
  description?: string;
}

const DEFAULT_RUBRICS: Record<string, RubricCategory[]> = {
  'sec-cy1-f26': [
    { id: 'cat-cy-1', name: 'Quizzes',                  weight: 14, description: 'Chapter quizzes' },
    { id: 'cat-cy-2', name: 'Labs',                     weight: 26, description: 'Penetration testing labs' },
    { id: 'cat-cy-3', name: 'Scenario Assignments',     weight: 10, description: 'Real-world scenario assignments' },
    { id: 'cat-cy-4', name: 'Discussions',              weight: 10, description: 'Online discussion participation' },
    { id: 'cat-cy-5', name: 'Final Project/Final Exam', weight: 40, description: 'Final project and exam' },
  ],
  'sec-ns1-f26': [
    { id: 'cat-ns-1', name: 'Discussion Questions',       weight: 10, description: 'Online discussion participation' },
    { id: 'cat-ns-2', name: 'Labs',                       weight: 15, description: 'Hands-on lab assignments' },
    { id: 'cat-ns-3', name: 'Quiz',                       weight: 25, description: 'Chapter quizzes' },
    { id: 'cat-ns-4', name: 'Assignments - Mid Term',     weight: 14, description: 'Midterm assignments' },
    { id: 'cat-ns-5', name: 'Final Exam - Final Project', weight: 36, description: 'Final exam and project' },
  ],
  'sec-os1-f26': [
    { id: 'cat-os-1', name: 'Attendance',                         weight: 10, description: 'Class attendance (mandatory)' },
    { id: 'cat-os-2', name: 'In-Class Assignments/Participation', weight: 20, description: 'In-class labs, activities and participation' },
    { id: 'cat-os-3', name: 'In-Class Quizzes',                   weight: 10, description: 'In-class quizzes' },
    { id: 'cat-os-4', name: 'Applied Analysis Assignments',       weight: 16, description: 'Applied OSINT analysis assignments' },
    { id: 'cat-os-5', name: 'Discussions',                        weight: 10, description: 'Online discussion participation' },
    { id: 'cat-os-6', name: 'Final Project',                      weight: 34, description: 'Final written report and project delivery' },
  ],
};

async function getRubric(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const courseId = req.query.get('courseId') ?? '';
    if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

    try {
      const entity = await rubricsTable().getEntity<{ categoriesJson: string }>('rubrics', courseId);
      return { status: 200, jsonBody: { categories: JSON.parse(entity.categoriesJson) } };
    } catch {
      return { status: 200, jsonBody: { categories: DEFAULT_RUBRICS[courseId] ?? [] } };
    }
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

async function saveRubric(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const body = await req.json() as { courseId?: string; categories?: RubricCategory[] };
    if (!body.courseId || !body.categories) return { status: 400, jsonBody: { error: 'courseId and categories required' } };

    await rubricsTable().upsertEntity({
      partitionKey: 'rubrics',
      rowKey: body.courseId,
      categoriesJson: JSON.stringify(body.categories),
      updatedAt: new Date().toISOString(),
    }, 'Replace');

    return { status: 200, jsonBody: { ok: true } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-rubric-get', { methods: ['GET'], authLevel: 'anonymous', route: 'instructor/rubric', handler: getRubric });
app.http('instructor-rubric-save', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/rubric', handler: saveRubric });
