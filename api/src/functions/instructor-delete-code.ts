import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { codesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import type { EnrollmentCode } from '../lib/types';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();

    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') {
      return { status: 403, jsonBody: { error: 'Instructor access required' } };
    }

    let body: { code?: string };
    try {
      body = await req.json() as { code?: string };
    } catch {
      return { status: 400, jsonBody: { error: 'Invalid request body' } };
    }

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
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message ?? 'Internal server error' } };
  }
}

app.http('instructor-delete-code', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/delete-code',
  handler,
});
