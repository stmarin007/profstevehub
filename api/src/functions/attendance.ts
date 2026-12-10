/**
 * Attendance endpoints (ADDITIVE) — enabled only for courses in ATTENDANCE_COURSES (ITSY 1371).
 *
 * Instructor
 *   GET  /api/instructor/attendance?courseId=           → sessions + roster + records + per-student summary
 *   POST /api/instructor/attendance/open                 { courseId, reopenSessionId? }
 *   POST /api/instructor/attendance/close                { courseId, sessionId }
 *   POST /api/instructor/attendance/set                  { courseId, sessionId, email, status, note? }
 *   POST /api/instructor/attendance/wipe                 { courseId, confirm: 'WIPE' }  → deletes ALL sessions + records
 *   POST /api/instructor/attendance/delete-session       { courseId, sessionId }
 * Student
 *   GET  /api/student/attendance?courseId=               → open session (if any) + own history/summary
 *   POST /api/student/attendance/check-in                { courseId, code }
 */
import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { randomInt, randomUUID } from 'crypto';
import { ensureTables, studentCoursesTable, usersTable, getTableClient } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import {
  ATTENDANCE_COURSES, MAX_ATTEMPTS, AttStatus,
  attendanceSessionsTable, attendanceRecordsTable, recordsPk, failsPk,
  courseToday, listSessions, loadAttendance, summarize,
} from '../lib/attendance';

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L — whiteboard friendly
const newCode = () => Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');

let attTablesReady = false;
async function ensureAttendanceTables() {
  await ensureTables();
  if (attTablesReady) return;
  for (const t of ['AttendanceSessions', 'AttendanceRecords']) {
    try { await getTableClient(t).createTable(); } catch (e: any) { if (e?.statusCode !== 409) throw e; }
  }
  attTablesReady = true;
}

const bad = (status: number, error: string): HttpResponseInit => ({ status, jsonBody: { error } });

async function instructorGuard(req: HttpRequest) {
  const user = await getSessionUser(req);
  if (!user || user.role !== 'instructor') return null;
  return user;
}

async function enrolledEmails(courseId: string): Promise<string[]> {
  const out: string[] = [];
  for await (const e of studentCoursesTable().listEntities({ queryOptions: { filter: `RowKey eq '${courseId}'` } })) {
    if ((e as any).status === 'dropped') continue; // dropped students leave the roster/report
    out.push(e.partitionKey as string);
  }
  return out;
}

async function isEnrolled(email: string, courseId: string): Promise<boolean> {
  try { const e = await studentCoursesTable().getEntity<any>(email, courseId); return e?.status !== 'dropped'; } catch { return false; }
}

// ── Instructor: report / live view ───────────────────────────────────────────
app.http('instructor-attendance', {
  methods: ['GET'], authLevel: 'anonymous', route: 'instructor/attendance',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureAttendanceTables();
      const user = await instructorGuard(req);
      if (!user) return bad(403, 'Forbidden');
      const courseId = req.query.get('courseId') ?? '';
      if (!ATTENDANCE_COURSES.has(courseId)) return { status: 200, jsonBody: { enabled: false } };

      const [data, emails] = await Promise.all([loadAttendance(courseId), enrolledEmails(courseId)]);
      const students = await Promise.all(emails.map(async email => {
        let firstName = email, lastName = '', username = '';
        try {
          const u = await usersTable().getEntity<any>('users', email);
          if (u.role === 'instructor') return null;
          firstName = u.firstName ?? email; lastName = u.lastName ?? ''; username = u.username ?? '';
        } catch { /* keep email */ }
        const s = summarize(data, email);
        return { email, firstName, lastName, username, summary: { present: s.present, absent: s.absent, excused: s.excused, counted: s.counted, pct: s.pct } };
      }));

      const records: Record<string, Record<string, { status: AttStatus; checkedInAt: string | null; source: string; note: string }>> = {};
      for (const s of data.sessions) {
        records[s.sessionId] = {};
        for (const [email, r] of Object.entries(data.records[s.sessionId] ?? {})) {
          records[s.sessionId][email] = {
            status: r.status,
            checkedInAt: r.checkedInAt,
            source: r.source,
            note: r.note,
          };
        }
      }

      return {
        status: 200,
        jsonBody: {
          enabled: true,
          today: courseToday(),
          sessions: data.sessions.map(s => ({
            sessionId: s.sessionId, date: s.date, label: s.label, code: s.code, status: s.status,
            openedAt: s.openedAt, closedAt: s.closedAt,
          })),
          students: students.filter(Boolean).sort((a: any, b: any) =>
            `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`)),
          records,
        },
      };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor: open (or reopen) a session ───────────────────────────────────
app.http('instructor-attendance-open', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/attendance/open',
  handler: async (req: HttpRequest): Promise<HttpResponseInit> => {
    try {
      await ensureAttendanceTables();
      const user = await instructorGuard(req);
      if (!user) return bad(403, 'Forbidden');
      const body = await req.json().catch(() => ({})) as { courseId?: string; reopenSessionId?: string };
      const courseId = body.courseId ?? '';
      if (!ATTENDANCE_COURSES.has(courseId)) return bad(400, 'Attendance is not enabled for this course.');

      const sessions = await listSessions(courseId);
      const alreadyOpen = sessions.find(s => s.status === 'open');
      if (alreadyOpen) return { status: 200, jsonBody: { sessionId: alreadyOpen.sessionId, code: alreadyOpen.code } };

      const now = new Date().toISOString();

      if (body.reopenSessionId) {
        const s = sessions.find(x => x.sessionId === body.reopenSessionId);
        if (!s) return bad(404, 'Session not found.');
        await attendanceSessionsTable().updateEntity(
          { partitionKey: courseId, rowKey: s.sessionId, status: 'open', closedAt: '' }, 'Merge');
        return { status: 200, jsonBody: { sessionId: s.sessionId, code: s.code } };
      }

      const { date, label } = courseToday();
      const sessionId = `${date}-${randomUUID().slice(0, 6)}`;
      const code = newCode();
      await attendanceSessionsTable().createEntity({
        partitionKey: courseId, rowKey: sessionId,
        date, label, code, status: 'open', openedAt: now, closedAt: '', openedBy: user.email,
      });
      return { status: 200, jsonBody: { sessionId, code } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor: close ────────────────────────────────────────────────────────
app.http('instructor-attendance-close', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/attendance/close',
  handler: async (req: HttpRequest): Promise<HttpResponseInit> => {
    try {
      await ensureAttendanceTables();
      if (!await instructorGuard(req)) return bad(403, 'Forbidden');
      const { courseId = '', sessionId = '' } = await req.json().catch(() => ({})) as any;
      if (!ATTENDANCE_COURSES.has(courseId) || !sessionId) return bad(400, 'courseId and sessionId required');
      await attendanceSessionsTable().updateEntity(
        { partitionKey: courseId, rowKey: sessionId, status: 'closed', closedAt: new Date().toISOString() }, 'Merge');
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor: manual override ──────────────────────────────────────────────
app.http('instructor-attendance-set', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/attendance/set',
  handler: async (req: HttpRequest): Promise<HttpResponseInit> => {
    try {
      await ensureAttendanceTables();
      if (!await instructorGuard(req)) return bad(403, 'Forbidden');
      const { courseId = '', sessionId = '', email = '', status = '', note } = await req.json().catch(() => ({})) as any;
      if (!ATTENDANCE_COURSES.has(courseId) || !sessionId || !email) return bad(400, 'courseId, sessionId and email required');
      if (!['present', 'absent', 'excused'].includes(status)) return bad(400, 'Invalid status');
      const pk = recordsPk(courseId, sessionId);
      let checkedInAt: string | null = null;
      let existingNote = '';
      try {
        const existing = await attendanceRecordsTable().getEntity<any>(pk, email);
        checkedInAt = existing.checkedInAt ?? null;
        existingNote = existing.note ?? '';
      } catch { /* new */ }
      await attendanceRecordsTable().upsertEntity({
        partitionKey: pk, rowKey: email, status,
        checkedInAt: checkedInAt ?? '', source: 'instructor',
        note: typeof note === 'string' ? note.trim().slice(0, 500) : existingNote,
        updatedAt: new Date().toISOString(),
      }, 'Replace');
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor: wipe ALL attendance for the course ───────────────────────────
app.http('instructor-attendance-wipe', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/attendance/wipe',
  handler: async (req: HttpRequest): Promise<HttpResponseInit> => {
    try {
      await ensureAttendanceTables();
      if (!await instructorGuard(req)) return bad(403, 'Forbidden');
      const { courseId = '', confirm = '' } = await req.json().catch(() => ({})) as any;
      if (!ATTENDANCE_COURSES.has(courseId)) return bad(400, 'Attendance is not enabled for this course.');
      if (confirm !== 'WIPE') return bad(400, 'Confirmation required.');
      const sessions = await listSessions(courseId);
      let records = 0;
      for (const s of sessions) {
        for (const pk of [recordsPk(courseId, s.sessionId), failsPk(courseId, s.sessionId)]) {
          const rows: string[] = [];
          for await (const e of attendanceRecordsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${pk}'` } })) rows.push(e.rowKey as string);
          for (const rk of rows) { await attendanceRecordsTable().deleteEntity(pk, rk).catch(() => {}); records++; }
        }
        await attendanceSessionsTable().deleteEntity(courseId, s.sessionId).catch(() => {});
      }
      return { status: 200, jsonBody: { ok: true, sessionsDeleted: sessions.length, recordsDeleted: records } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor: delete a session opened by mistake ───────────────────────────
app.http('instructor-attendance-delete-session', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/attendance/delete-session',
  handler: async (req: HttpRequest): Promise<HttpResponseInit> => {
    try {
      await ensureAttendanceTables();
      if (!await instructorGuard(req)) return bad(403, 'Forbidden');
      const { courseId = '', sessionId = '' } = await req.json().catch(() => ({})) as any;
      if (!ATTENDANCE_COURSES.has(courseId) || !sessionId) return bad(400, 'courseId and sessionId required');
      for (const pk of [recordsPk(courseId, sessionId), failsPk(courseId, sessionId)]) {
        const rows: string[] = [];
        for await (const e of attendanceRecordsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${pk}'` } })) rows.push(e.rowKey as string);
        for (const rk of rows) await attendanceRecordsTable().deleteEntity(pk, rk).catch(() => {});
      }
      await attendanceSessionsTable().deleteEntity(courseId, sessionId).catch(() => {});
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Student: status + history ────────────────────────────────────────────────
app.http('student-attendance', {
  methods: ['GET'], authLevel: 'anonymous', route: 'student/attendance',
  handler: async (req: HttpRequest): Promise<HttpResponseInit> => {
    try {
      await ensureAttendanceTables();
      const user = await getSessionUser(req);
      if (!user) return bad(401, 'Not authenticated');
      const courseId = req.query.get('courseId') ?? '';
      if (!ATTENDANCE_COURSES.has(courseId)) return { status: 200, jsonBody: { enabled: false } };
      if (!await isEnrolled(user.email, courseId)) return { status: 200, jsonBody: { enabled: false } };

      const data = await loadAttendance(courseId);
      const s = summarize(data, user.email);
      const open = data.sessions.find(x => x.status === 'open');
      let openInfo = null;
      if (open) {
        const rec = data.records[open.sessionId]?.[user.email];
        let attempts = 0;
        try { attempts = Number((await attendanceRecordsTable().getEntity<any>(failsPk(courseId, open.sessionId), user.email)).count ?? 0); } catch {}
        openInfo = {
          sessionId: open.sessionId, label: open.label,
          checkedIn: rec?.status === 'present' || rec?.status === 'excused',
          checkedInAt: rec?.checkedInAt ?? null,
          locked: attempts >= MAX_ATTEMPTS,
        };
      }
      return {
        status: 200,
        jsonBody: {
          enabled: true, open: openInfo,
          summary: { present: s.present, absent: s.absent, excused: s.excused, counted: s.counted, pct: s.pct },
          history: s.items.slice().reverse(),
        },
      };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Student: check in with the code on the whiteboard ────────────────────────
app.http('student-attendance-check-in', {
  methods: ['POST'], authLevel: 'anonymous', route: 'student/attendance/check-in',
  handler: async (req: HttpRequest): Promise<HttpResponseInit> => {
    try {
      await ensureAttendanceTables();
      const user = await getSessionUser(req);
      if (!user) return bad(401, 'Not authenticated');
      const { courseId = '', code = '' } = await req.json().catch(() => ({})) as any;
      if (!ATTENDANCE_COURSES.has(courseId)) return bad(400, 'Attendance is not enabled for this course.');
      if (!await isEnrolled(user.email, courseId)) return bad(403, 'You are not enrolled in this course.');

      const open = (await listSessions(courseId)).find(s => s.status === 'open');
      if (!open) return bad(409, 'Attendance is closed right now.');

      const pk = recordsPk(courseId, open.sessionId);
      try {
        const existing = await attendanceRecordsTable().getEntity<any>(pk, user.email);
        if (existing.status === 'present' || existing.status === 'excused') {
          return { status: 200, jsonBody: { ok: true, already: true, checkedInAt: existing.checkedInAt } };
        }
      } catch { /* none yet */ }

      const fpk = failsPk(courseId, open.sessionId);
      let attempts = 0;
      try { attempts = Number((await attendanceRecordsTable().getEntity<any>(fpk, user.email)).count ?? 0); } catch {}
      if (attempts >= MAX_ATTEMPTS) return bad(429, 'Too many incorrect attempts. Please see your instructor.');

      const normalized = String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (normalized !== open.code) {
        attempts++;
        await attendanceRecordsTable().upsertEntity({ partitionKey: fpk, rowKey: user.email, count: attempts }, 'Replace');
        const left = MAX_ATTEMPTS - attempts;
        return bad(400, left > 0 ? `Incorrect code. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many incorrect attempts. Please see your instructor.');
      }

      const now = new Date().toISOString();
      await attendanceRecordsTable().upsertEntity({
        partitionKey: pk, rowKey: user.email, status: 'present',
        checkedInAt: now, source: 'student', updatedAt: now,
      }, 'Replace');
      return { status: 200, jsonBody: { ok: true, checkedInAt: now } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});
