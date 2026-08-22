import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { getSessionUser } from '../lib/auth';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  const user = await getSessionUser(req);
  if (!user) return { status: 401, jsonBody: { error: 'Not authenticated' } };
  return { status: 200, jsonBody: user };
}

app.http('auth-me', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'auth/me',
  handler,
});
