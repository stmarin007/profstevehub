import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { codesTable, ensureTables } from '../lib/db';
import { getSessionUser, generateEnrollmentCode } from '../lib/auth';
import type { EnrollmentCode } from '../lib/types';

const COURSES: Record<string, string> = {
  'sec-cy1-f26': 'CYBR 4310 — Penetration Testing',
  'sec-ns1-f26': 'ITSY 2301 — Firewalls and Network Security',
};
const COURSE_PREFIXES: Record<string, string> = {
  'sec-cy1-f26': 'CYBR',
  'sec-ns1-f26': 'ITSY',
};

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();

    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') {
      return { status: 403, jsonBody: { error: 'Instructor access required' } };
    }

    // GET — list all codes this instructor created
    if (req.method === 'GET') {
      const codes: EnrollmentCode[] = [];
      for await (const entity of codesTable().listEntities<EnrollmentCode>({
        queryOptions: { filter: `PartitionKey eq 'codes' and createdBy eq '${user.email}'` },
      })) {
        codes.push(entity);
      }
      codes.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return { status: 200, jsonBody: codes };
    }

    // POST — generate a new code
    if (req.method === 'POST') {
      const body = await req.json() as { courseId?: string };
      const { courseId } = body;

      if (!courseId || !COURSES[courseId]) {
        return { status: 400, jsonBody: { error: 'Invalid course ID' } };
      }

      const code      = generateEnrollmentCode(COURSE_PREFIXES[courseId]);
      const now       = new Date();
      const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

      const enrollmentCode: EnrollmentCode = {
        partitionKey: 'codes',
        rowKey: code,
        courseId,
        courseName: COURSES[courseId],
        createdBy: user.email,
        used: false,
        expiresAt,
        createdAt: now.toISOString(),
      };
      await codesTable().createEntity(enrollmentCode);
      return { status: 201, jsonBody: enrollmentCode };
    }

    // DELETE — remove a code (read code from body, not query string)
    if (req.method === 'DELETE') {
      let body: { code?: string };
      try { body = await req.json() as { code?: string }; } catch { body = {}; }

      const code = (body.code ?? '').toUpperCase().trim();
      if (!code) return { status: 400, jsonBody: { error: 'code is required' } };

      let existing: EnrollmentCode;
      try {
        existing = await codesTable().getEntity<EnrollmentCode>('codes', code);
      } catch {
        return { status: 404, jsonBody: { error: 'Code not found' } };
      }

      if (existing.createdBy !== user.email) {
        return { status: 403, jsonBody: { error: 'Not your code' } };
      }

      await codesTable().deleteEntity('codes', code);
      return { status: 200, jsonBody: { ok: true } };
    }

    return { status: 405, jsonBody: { error: 'Method not allowed' } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message ?? 'Internal server error' } };
  }
}

app.http('instructor-codes', {
  methods: ['GET', 'POST', 'DELETE'],
  authLevel: 'anonymous',
  route: 'instructor/codes',
  handler,
});
