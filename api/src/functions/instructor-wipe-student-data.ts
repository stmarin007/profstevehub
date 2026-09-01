import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import {
  usersTable, usernameIndexTable, sessionsTable, studentCoursesTable,
  studentGradesTable, quizSubmissionsTable, assignmentSubmissionsTable,
  pointEventsTable, ensureTables,
} from '../lib/db';
import { TableClient } from '@azure/data-tables';
import { getSessionUser } from '../lib/auth';

async function wipeAll(client: TableClient): Promise<number> {
  const toDelete: { pk: string; rk: string }[] = [];
  for await (const e of client.listEntities()) {
    toDelete.push({ pk: e.partitionKey as string, rk: e.rowKey as string });
  }
  for (const { pk, rk } of toDelete) {
    try { await client.deleteEntity(pk, rk); } catch {}
  }
  return toDelete.length;
}

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const wipedEmails = new Set<string>();
    const usersToDelete: { pk: string; rk: string }[] = [];
    for await (const u of usersTable().listEntities()) {
      if ((u as any).role !== 'instructor') {
        usersToDelete.push({ pk: u.partitionKey as string, rk: u.rowKey as string });
        wipedEmails.add(u.rowKey as string);
      }
    }
    for (const { pk, rk } of usersToDelete) {
      try { await usersTable().deleteEntity(pk, rk); } catch {}
    }

    const unToDelete: { pk: string; rk: string }[] = [];
    for await (const e of usernameIndexTable().listEntities()) {
      if (wipedEmails.has((e as any).email as string)) {
        unToDelete.push({ pk: e.partitionKey as string, rk: e.rowKey as string });
      }
    }
    for (const { pk, rk } of unToDelete) {
      try { await usernameIndexTable().deleteEntity(pk, rk); } catch {}
    }

    const [sessions, enrollments, grades, quizSubs, assignSubs, points] = await Promise.all([
      wipeAll(sessionsTable()),
      wipeAll(studentCoursesTable()),
      wipeAll(studentGradesTable()),
      wipeAll(quizSubmissionsTable()),
      wipeAll(assignmentSubmissionsTable()),
      wipeAll(pointEventsTable()),
    ]);

    return {
      status: 200,
      jsonBody: {
        success: true,
        deleted: {
          users: usersToDelete.length, usernameIndex: unToDelete.length,
          sessions, enrollments, grades, quizSubmissions: quizSubs,
          assignmentSubmissions: assignSubs, pointEvents: points,
        },
      },
    };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-wipe-student-data', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/wipe-student-data', handler });
