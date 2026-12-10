/**
 * Live Participation Questions (ADDITIVE) — enabled for every course EXCEPT ITSY 2301.
 * The manual Extra Points flow (instructor-points.ts) is untouched; approved responses are
 * written to PointEvents with the exact same shape, so they appear everywhere points do.
 *
 * Storage
 *   LiveQuestions          PK = courseId                  RK = questionId
 *       label, category, points, mode ('hand'|'typed'), maxWinners, approvedCount,
 *       status ('open'|'closed'), createdAt, closedAt, createdBy
 *   LiveQuestionResponses  PK = `${courseId}:${questionId}` RK = email
 *       username, firstName, lastName, answer, respondedAt,
 *       status ('pending'|'approved'|'declined'), pointEventId, decidedAt
 *
 * Instructor
 *   GET  /api/instructor/live-questions?courseId=
 *   POST /api/instructor/live-questions/launch   { courseId, label, category, points, mode, maxWinners }
 *   POST /api/instructor/live-questions/decide   { courseId, questionId, email, decision: 'approve'|'decline'|'reset' }
 *   POST /api/instructor/live-questions/close    { courseId, questionId }
 * Student
 *   GET  /api/student/live-question?courseId=
 *   POST /api/student/live-question/respond      { courseId, questionId, answer? }
 */
import { app, HttpRequest, HttpResponseInit } from '@azure/functions';
import { randomUUID } from 'crypto';
import { ensureTables, getTableClient, studentCoursesTable } from '../lib/db';
import { getSessionUser } from '../lib/auth';

export const LIVE_Q_COURSES = new Set(['sec-cy1-f26', 'sec-os1-f26', 'sec-test-f26']); // NOT sec-ns1-f26
const CATEGORIES = new Set(['participation', 'question', 'bonus', 'challenge']); // Kahoot stays manual
const RECENT_RESULT_MS = 5 * 60 * 1000; // students keep seeing their result for 5 min after close

const questionsTable = () => getTableClient('LiveQuestions');
const responsesTable = () => getTableClient('LiveQuestionResponses');
const pointsTable    = () => getTableClient('PointEvents');
const rpk = (courseId: string, questionId: string) => `${courseId}:${questionId}`;

let ready = false;
async function ensureLiveTables() {
  await ensureTables();
  if (ready) return;
  for (const t of ['LiveQuestions', 'LiveQuestionResponses']) {
    try { await getTableClient(t).createTable(); } catch (e: any) { if (e?.statusCode !== 409) throw e; }
  }
  ready = true;
}

const bad = (status: number, error: string): HttpResponseInit => ({ status, jsonBody: { error } });

interface Question {
  questionId: string; label: string; category: string; points: number; mode: 'hand' | 'typed';
  maxWinners: number; approvedCount: number; status: 'open' | 'closed'; createdAt: string; closedAt: string;
}
interface Resp {
  email: string; username: string; firstName: string; lastName: string; answer: string;
  respondedAt: string; status: 'pending' | 'approved' | 'declined'; pointEventId: string; decidedAt: string;
}

const toQuestion = (e: any): Question => ({
  questionId: e.rowKey, label: e.label ?? '', category: e.category ?? 'participation', points: Number(e.points ?? 0),
  mode: e.mode === 'typed' ? 'typed' : 'hand', maxWinners: Number(e.maxWinners ?? 1), approvedCount: Number(e.approvedCount ?? 0),
  status: e.status === 'open' ? 'open' : 'closed', createdAt: e.createdAt ?? '', closedAt: e.closedAt ?? '',
});
const toResp = (e: any): Resp => ({
  email: e.rowKey, username: e.username ?? '', firstName: e.firstName ?? '', lastName: e.lastName ?? '', answer: e.answer ?? '',
  respondedAt: e.respondedAt ?? '', status: ['approved', 'declined'].includes(e.status) ? e.status : 'pending',
  pointEventId: e.pointEventId ?? '', decidedAt: e.decidedAt ?? '',
});

async function listQuestions(courseId: string): Promise<Question[]> {
  const out: Question[] = [];
  for await (const e of questionsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) out.push(toQuestion(e));
  out.sort((a, b) => b.createdAt.localeCompare(a.createdAt)); // newest first
  return out;
}
async function listResponses(courseId: string, questionId: string): Promise<Resp[]> {
  const out: Resp[] = [];
  for await (const e of responsesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${rpk(courseId, questionId)}'` } })) out.push(toResp(e));
  out.sort((a, b) => a.respondedAt.localeCompare(b.respondedAt)); // first to respond first
  return out;
}
async function isEnrolled(email: string, courseId: string) {
  try { const e = await studentCoursesTable().getEntity<any>(email, courseId); return e?.status !== 'dropped'; } catch { return false; }
}
async function instructor(req: HttpRequest) {
  const u = await getSessionUser(req);
  return u && u.role === 'instructor' ? u : null;
}

// ── Instructor: current question + history ───────────────────────────────────
app.http('instructor-live-questions', {
  methods: ['GET'], authLevel: 'anonymous', route: 'instructor/live-questions',
  handler: async (req) => {
    try {
      await ensureLiveTables();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const courseId = req.query.get('courseId') ?? '';
      if (!LIVE_Q_COURSES.has(courseId)) return { status: 200, jsonBody: { enabled: false } };
      const questions = await listQuestions(courseId);
      const open = questions.find(q => q.status === 'open') ?? null;
      const history = await Promise.all(questions.filter(q => q.status === 'closed').slice(0, 15).map(async q => ({
        ...q,
        winners: (await listResponses(courseId, q.questionId)).filter(r => r.status === 'approved').map(r => `${r.firstName} ${r.lastName}`.trim() || r.username),
      })));
      return {
        status: 200,
        jsonBody: { enabled: true, open: open ? { ...open, responses: await listResponses(courseId, open.questionId) } : null, history },
      };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor: launch ───────────────────────────────────────────────────────
app.http('instructor-live-questions-launch', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/live-questions/launch',
  handler: async (req) => {
    try {
      await ensureLiveTables();
      const user = await instructor(req);
      if (!user) return bad(403, 'Forbidden');
      const b = await req.json().catch(() => ({})) as any;
      const courseId = String(b.courseId ?? '');
      if (!LIVE_Q_COURSES.has(courseId)) return bad(400, 'Live questions are not enabled for this course.');
      const label = String(b.label ?? '').trim().slice(0, 120);
      const category = String(b.category ?? 'participation');
      const points = Math.round(Number(b.points));
      const maxWinners = Math.round(Number(b.maxWinners));
      if (!label) return bad(400, 'Description / Label is required.');
      if (!CATEGORIES.has(category)) return bad(400, 'Invalid category.');
      if (!(points >= 1 && points <= 100)) return bad(400, 'Points must be between 1 and 100.');
      if (!(maxWinners >= 1 && maxWinners <= 50)) return bad(400, 'Answers accepted must be between 1 and 50.');

      const existing = (await listQuestions(courseId)).find(q => q.status === 'open');
      if (existing) return bad(409, 'A question is already open for this course. Close it first.');

      const questionId = `${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}-${randomUUID().slice(0, 6)}`;
      await questionsTable().createEntity({
        partitionKey: courseId, rowKey: questionId, label, category, points,
        mode: b.mode === 'typed' ? 'typed' : 'hand', maxWinners, approvedCount: 0,
        status: 'open', createdAt: new Date().toISOString(), closedAt: '', createdBy: user.username,
      });
      return { status: 200, jsonBody: { questionId } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor: approve / decline / reset a response ─────────────────────────
app.http('instructor-live-questions-decide', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/live-questions/decide',
  handler: async (req) => {
    try {
      await ensureLiveTables();
      const user = await instructor(req);
      if (!user) return bad(403, 'Forbidden');
      const { courseId = '', questionId = '', email = '', decision = '' } = await req.json().catch(() => ({})) as any;
      if (!LIVE_Q_COURSES.has(courseId) || !questionId || !email) return bad(400, 'Missing fields');
      if (!['approve', 'decline', 'reset'].includes(decision)) return bad(400, 'Invalid decision');

      let q: Question;
      try { q = toQuestion(await questionsTable().getEntity(courseId, questionId)); } catch { return bad(404, 'Question not found'); }
      let r: Resp;
      try { r = toResp(await responsesTable().getEntity(rpk(courseId, questionId), email)); } catch { return bad(404, 'Response not found'); }

      const now = new Date().toISOString();
      let approvedCount = q.approvedCount;

      // Undo a previous approval (removes the awarded points)
      if (r.status === 'approved' && decision !== 'approve') {
        if (r.pointEventId) { try { await pointsTable().deleteEntity(courseId, r.pointEventId); } catch (e: any) { if (e?.statusCode !== 404) throw e; } }
        approvedCount = Math.max(0, approvedCount - 1);
        r.pointEventId = '';
      }

      if (decision === 'approve' && r.status !== 'approved') {
        if (q.status !== 'open') return bad(409, 'This question is closed.');
        if (approvedCount >= q.maxWinners) return bad(409, 'All points for this question have been assigned.');
        const pointEventId = randomUUID();
        await pointsTable().createEntity({
          partitionKey: courseId, rowKey: pointEventId,
          studentUsername: r.username, category: q.category, label: q.label,
          points: q.points, note: q.mode === 'typed' ? `Live question — "${r.answer.slice(0, 200)}"` : 'Live question',
          awardedAt: now, awardedBy: user.username,
        });
        r.pointEventId = pointEventId;
        approvedCount++;
      }

      const newStatus = decision === 'approve' ? 'approved' : decision === 'decline' ? 'declined' : 'pending';
      await responsesTable().updateEntity({
        partitionKey: rpk(courseId, questionId), rowKey: email,
        status: newStatus, pointEventId: r.pointEventId, decidedAt: newStatus === 'pending' ? '' : now,
      }, 'Merge');

      // Auto-close once every accepted answer has been assigned
      const autoClose = q.status === 'open' && approvedCount >= q.maxWinners;
      await questionsTable().updateEntity({
        partitionKey: courseId, rowKey: questionId, approvedCount,
        ...(autoClose ? { status: 'closed', closedAt: now } : {}),
      }, 'Merge');
      return { status: 200, jsonBody: { ok: true, approvedCount, closed: autoClose || q.status === 'closed' } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor: close early ──────────────────────────────────────────────────
app.http('instructor-live-questions-close', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/live-questions/close',
  handler: async (req) => {
    try {
      await ensureLiveTables();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const { courseId = '', questionId = '' } = await req.json().catch(() => ({})) as any;
      if (!LIVE_Q_COURSES.has(courseId) || !questionId) return bad(400, 'Missing fields');
      await questionsTable().updateEntity({ partitionKey: courseId, rowKey: questionId, status: 'closed', closedAt: new Date().toISOString() }, 'Merge');
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Student: current question / my latest result ─────────────────────────────
app.http('student-live-question', {
  methods: ['GET'], authLevel: 'anonymous', route: 'student/live-question',
  handler: async (req) => {
    try {
      await ensureLiveTables();
      const user = await getSessionUser(req);
      if (!user) return bad(401, 'Not authenticated');
      const courseId = req.query.get('courseId') ?? '';
      if (!LIVE_Q_COURSES.has(courseId) || !await isEnrolled(user.email, courseId)) return { status: 200, jsonBody: { enabled: false } };

      const questions = await listQuestions(courseId);
      const open = questions.find(q => q.status === 'open');
      const recent = !open ? questions.find(q => q.closedAt && Date.now() - new Date(q.closedAt).getTime() < RECENT_RESULT_MS) : undefined;
      const q = open ?? recent;
      if (!q) return { status: 200, jsonBody: { enabled: true, question: null } };

      const responses = await listResponses(courseId, q.questionId);
      const idx = responses.findIndex(r => r.email === user.email);
      const mine = idx >= 0 ? responses[idx] : null;
      if (!open && !mine) return { status: 200, jsonBody: { enabled: true, question: null } };

      return {
        status: 200,
        jsonBody: {
          enabled: true,
          question: {
            questionId: q.questionId, label: q.label, category: q.category, points: q.points, mode: q.mode,
            status: q.status, spotsLeft: Math.max(0, q.maxWinners - q.approvedCount),
            myResponse: mine ? { status: mine.status, answer: mine.answer, position: idx + 1, respondedAt: mine.respondedAt } : null,
          },
        },
      };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Student: respond ─────────────────────────────────────────────────────────
app.http('student-live-question-respond', {
  methods: ['POST'], authLevel: 'anonymous', route: 'student/live-question/respond',
  handler: async (req) => {
    try {
      await ensureLiveTables();
      const user = await getSessionUser(req);
      if (!user) return bad(401, 'Not authenticated');
      const { courseId = '', questionId = '', answer = '' } = await req.json().catch(() => ({})) as any;
      if (!LIVE_Q_COURSES.has(courseId)) return bad(400, 'Not enabled for this course.');
      if (!await isEnrolled(user.email, courseId)) return bad(403, 'You are not enrolled in this course.');

      let q: Question;
      try { q = toQuestion(await questionsTable().getEntity(courseId, questionId)); } catch { return bad(404, 'Question not found'); }
      if (q.status !== 'open') return bad(409, 'This question is closed.');
      const text = String(answer ?? '').trim().slice(0, 500);
      if (q.mode === 'typed' && !text) return bad(400, 'Please type your answer.');

      try {
        await responsesTable().createEntity({
          partitionKey: rpk(courseId, questionId), rowKey: user.email,
          username: user.username, firstName: user.firstName ?? '', lastName: user.lastName ?? '',
          answer: q.mode === 'typed' ? text : '', respondedAt: new Date().toISOString(),
          status: 'pending', pointEventId: '', decidedAt: '',
        });
      } catch (e: any) {
        if (e?.statusCode === 409) return { status: 200, jsonBody: { ok: true, already: true } };
        throw e;
      }
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});
