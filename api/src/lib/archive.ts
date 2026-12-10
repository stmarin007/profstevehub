/**
 * Archived (read-only) courses — ADDITIVE, global guard.
 *
 * Registers an Azure Functions pre-invocation hook that wraps every HTTP handler. For
 * instructor/student WRITE requests (POST/PUT/PATCH) that target an archived course, the
 * request is rejected with 423 before the original handler runs. The same guard also blocks
 * student writes from students marked DROPPED in that course (read-only access). Nothing else changes:
 *   • GET requests (viewing, exports) are always allowed.
 *   • Deletions are allowed (DELETE method, or routes containing "delete"/"wipe"), per instructor request.
 *   • Auth, password, heartbeat, ToS and message-dismiss routes are never blocked.
 *
 * The course is resolved from ?courseId=, body.courseId, or looked up from
 * body.quizId / body.assignmentId / body.templateKey for endpoints that don't send a courseId.
 */
import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { getTableClient, studentCoursesTable } from './db';
import { getSessionUser } from './auth';

export const ARCHIVED_COURSES: Record<string, string> = {
  'sec-ns1-f26': 'ITSY 2301 — Firewalls and Network Security',
};

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH']);
const EXEMPT = [
  /^\/api\/auth\//,
  /^\/api\/student\/(heartbeat|dismiss-message|change-password|accept-tos)$/,
  /\/import-validate$/,
  /delete|wipe/i,
];

async function lookupByRowKey(table: string, rowKey: string): Promise<string> {
  if (!rowKey || /'/.test(rowKey)) return '';
  for await (const e of getTableClient(table).listEntities({ queryOptions: { filter: `RowKey eq '${rowKey}'` } })) {
    return e.partitionKey as string;
  }
  return '';
}

async function resolveCourseId(req: HttpRequest): Promise<string> {
  const q = req.query.get('courseId');
  if (q) return q;
  let body: any = null;
  try { body = await req.clone().json(); } catch { return ''; }
  if (!body || typeof body !== 'object') return '';
  if (typeof body.courseId === 'string' && body.courseId) return body.courseId;
  try {
    if (typeof body.quizId === 'string') return await lookupByRowKey('Quizzes', body.quizId);
    if (typeof body.assignmentId === 'string') return await lookupByRowKey('Assignments', body.assignmentId);
    const templateKey = typeof body.templateKey === 'string' ? body.templateKey : body?.template?.key;
    if (typeof templateKey === 'string' && templateKey && !/'/.test(templateKey)) {
      const t = await getTableClient('LabTemplates').getEntity<any>('templates', templateKey).catch(() => null);
      return (t?.courseId as string) ?? '';
    }
  } catch { /* fall through — never block on lookup failure */ }
  return '';
}

app.hook.preInvocation((hookCtx) => {
  const original = hookCtx.functionHandler;
  hookCtx.functionHandler = async (input: unknown, ctx: InvocationContext) => {
    const req = input as HttpRequest;
    if (req && typeof (req as any).method === 'string' && typeof (req as any).url === 'string' && WRITE_METHODS.has(req.method.toUpperCase())) {
      let path = '';
      try { path = new URL(req.url).pathname; } catch { /* ignore */ }
      if (/^\/api\/(instructor|student)\//.test(path) && !EXEMPT.some(rx => rx.test(path))) {
        const courseId = await resolveCourseId(req);
        if (courseId && ARCHIVED_COURSES[courseId]) {
          const res: HttpResponseInit = {
            status: 423,
            jsonBody: { error: `${ARCHIVED_COURSES[courseId]} has ended and is archived (read-only). Viewing and exports are still available.` },
          };
          return res;
        }
        // Dropped students keep read-only access: block any student write for that course
        if (courseId && path.startsWith('/api/student/')) {
          try {
            const user = await getSessionUser(req);
            if (user && user.role !== 'instructor') {
              const enr: any = await studentCoursesTable().getEntity(user.email, courseId).catch(() => null);
              if (enr?.status === 'dropped') {
                const res: HttpResponseInit = {
                  status: 423,
                  jsonBody: { error: 'You have been marked as dropped from this course. You can still view it, but you can no longer submit or respond.' },
                };
                return res;
              }
            }
          } catch { /* never block on lookup failure */ }
        }
      }
    }
    return (original as any)(input, ctx);
  };
});
