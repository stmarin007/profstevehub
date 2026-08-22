import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { sessionsTable } from '../lib/db';
import { clearSessionCookie } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  const cookieHeader = req.headers.get('cookie') ?? '';
  const match = cookieHeader.match(/session=([^;]+)/);
  if (match) {
    await sessionsTable().deleteEntity('sessions', match[1]).catch(() => {});
  }
  return {
    status: 200,
    headers: { 'Set-Cookie': clearSessionCookie() },
    jsonBody: { success: true },
  };
}

app.http('auth-logout', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'auth/logout',
  handler,
});
