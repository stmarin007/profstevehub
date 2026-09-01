import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { userHeartbeatsTable, usersTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };
    const courseId = req.query.get('courseId') ?? '';
    const cutoff = new Date(Date.now() - 90000).toISOString();
    const online: any[] = [];
    for await (const h of userHeartbeatsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
      const lastSeen = (h as any).lastSeen as string;
      if (lastSeen && lastSeen >= cutoff) {
        const email = h.rowKey as string;
        let firstName = email, lastName = '';
        try {
          const u = await usersTable().getEntity<any>('users', email);
          firstName = u.firstName ?? email; lastName = u.lastName ?? '';
        } catch {}
        online.push({ email, firstName, lastName, lastSeen });
      }
    }
    return { status: 200, jsonBody: { students: online } };
  } catch (e: any) { return { status: 500, jsonBody: { error: e?.message } }; }
}
app.http('instructor-online-students', { methods: ['GET'], authLevel: 'anonymous', route: 'instructor/online-students', handler });
