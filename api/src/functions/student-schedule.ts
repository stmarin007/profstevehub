import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { scheduleItemsTable, assignmentsTable, quizzesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
    const courseId = req.query.get('courseId') ?? '';
    const items: any[] = [];

    for await (const e of scheduleItemsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      const startDate = (e as any).startDate as string;
      if (!startDate) continue;
      items.push({
        id: e.rowKey, type: 'event', title: (e as any).title ?? 'Event',
        date: startDate, endDate: (e as any).endDate ?? null,
        description: (e as any).description ?? '',
      });
    }

    for await (const e of assignmentsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      const dueDate = (e as any).dueDate as string;
      if (!dueDate) continue;
      items.push({
        id: e.rowKey, type: 'assignment', title: (e as any).title ?? 'Assignment',
        date: dueDate, categoryName: (e as any).categoryName ?? '',
        description: (e as any).description ?? '',
      });
    }

    for await (const e of quizzesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      const from = (e as any).availableFrom as string;
      if (!from) continue;
      items.push({
        id: e.rowKey, type: 'quiz', title: (e as any).title ?? 'Quiz',
        date: from, endDate: (e as any).availableTo ?? null,
        description: (e as any).description ?? '',
      });
    }

    items.sort((a, b) => a.date.localeCompare(b.date));
    return { status: 200, jsonBody: { items } };
  } catch (e: any) { return { status: 500, jsonBody: { error: e?.message } }; }
}
app.http('student-schedule', { methods: ['GET'], authLevel: 'anonymous', route: 'student/schedule', handler });
