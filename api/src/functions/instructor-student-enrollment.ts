/**
 * Student enrollment management (ADDITIVE): mark DROPPED / reactivate, last attendance lookup,
 * and REMOVE a student from one course.
 *
 *   GET  /api/instructor/students/last-attendance?courseId=&email=
 *   POST /api/instructor/students/set-status   { courseId, email, status: 'dropped'|'active', lastAttendanceDate? }
 *   POST /api/instructor/students/remove       { courseId, email, confirm: 'REMOVE' }
 *
 * Route names intentionally avoid "delete"/"wipe" so the archived-course guard (lib/archive.ts)
 * also blocks these actions for concluded courses. Courses without attendance (e.g. CYBR 4310)
 * simply return no last-attendance date — the instructor can type one or leave it blank.
 */
import { app, HttpRequest, HttpResponseInit } from '@azure/functions';
import {
  ensureTables, getTableClient, studentCoursesTable, usersTable, usernameIndexTable, sessionsTable,
  studentGradesTable, quizzesTable, quizSubmissionsTable, assignmentsTable, assignmentSubmissionsTable,
  pointEventsTable, labAssignmentsV2Table, podAssignmentsTable, finalProjectGroupsTable,
} from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { ARCHIVED_COURSES } from '../lib/archive';
import { listSessions, listRecords, attendanceRecordsTable, recordsPk, failsPk } from '../lib/attendance';

const bad = (status: number, error: string): HttpResponseInit => ({ status, jsonBody: { error } });
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE = (s: string) => !/'/.test(s);

async function instructor(req: HttpRequest) { const u = await getSessionUser(req); return u?.role === 'instructor' ? u : null; }

/** Latest attendance session where the student was PRESENT (YYYY-MM-DD), or '' if none / no attendance. */
async function lastAttendance(courseId: string, email: string): Promise<{ date: string; sessions: number }> {
  let sessions: any[] = [];
  try { sessions = await listSessions(courseId); } catch { return { date: '', sessions: 0 }; }
  let best = '';
  for (const s of sessions) {
    try {
      const recs = await listRecords(courseId, s.sessionId);
      if (recs[email]?.status === 'present' && s.date > best) best = s.date;
    } catch { /* skip */ }
  }
  return { date: best, sessions: sessions.length };
}

async function deleteWhere(table: ReturnType<typeof getTableClient>, filter: string, keep?: (e: any) => boolean): Promise<number> {
  const rows: { pk: string; rk: string }[] = [];
  for await (const e of table.listEntities<any>({ queryOptions: { filter } })) {
    if (keep && keep(e)) continue;
    rows.push({ pk: e.partitionKey as string, rk: e.rowKey as string });
  }
  for (const r of rows) await table.deleteEntity(r.pk, r.rk).catch(() => {});
  return rows.length;
}
const tryDelete = (table: ReturnType<typeof getTableClient>, pk: string, rk: string) =>
  table.deleteEntity(pk, rk).then(() => 1).catch(() => 0);

// ── Last attendance (prefills the "Dropped" form) ───────────────────────────
app.http('instructor-students-last-attendance', {
  methods: ['GET'], authLevel: 'anonymous', route: 'instructor/students/last-attendance',
  handler: async (req) => {
    try {
      await ensureTables();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const courseId = req.query.get('courseId') ?? '', email = req.query.get('email') ?? '';
      if (!courseId || !email || !SAFE(courseId)) return bad(400, 'courseId and email required');
      const r = await lastAttendance(courseId, email);
      return { status: 200, jsonBody: { date: r.date, hasAttendance: r.sessions > 0 } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Mark dropped / reactivate ────────────────────────────────────────────────
app.http('instructor-students-set-status', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/students/set-status',
  handler: async (req) => {
    try {
      await ensureTables();
      const user = await instructor(req);
      if (!user) return bad(403, 'Forbidden');
      const { courseId = '', email = '', status = '', lastAttendanceDate } = await req.json().catch(() => ({})) as any;
      if (!courseId || !email) return bad(400, 'courseId and email required');
      if (ARCHIVED_COURSES[courseId]) return bad(423, 'This course has ended and is archived.');
      if (!['dropped', 'active'].includes(status)) return bad(400, 'Invalid status');
      let enr: any;
      try { enr = await studentCoursesTable().getEntity<any>(email, courseId); } catch { return bad(404, 'Student is not enrolled in this course.'); }

      if (status === 'dropped') {
        let date = typeof lastAttendanceDate === 'string' ? lastAttendanceDate.trim() : undefined;
        if (date === undefined) date = (await lastAttendance(courseId, email)).date; // auto from attendance
        if (date && !DATE_RE.test(date)) return bad(400, 'Last attendance date must be YYYY-MM-DD.');
        await studentCoursesTable().updateEntity({
          partitionKey: enr.partitionKey, rowKey: enr.rowKey,
          status: 'dropped', droppedAt: new Date().toISOString(), lastAttendanceDate: date ?? '', droppedBy: user.email,
        }, 'Merge');
        return { status: 200, jsonBody: { ok: true, lastAttendanceDate: date ?? '' } };
      }
      await studentCoursesTable().updateEntity({
        partitionKey: enr.partitionKey, rowKey: enr.rowKey, status: 'active', droppedAt: '', lastAttendanceDate: '', droppedBy: '',
      }, 'Merge');
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Remove a student from ONE course (and delete the account if no courses remain) ──
app.http('instructor-students-remove', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/students/remove',
  handler: async (req) => {
    try {
      await ensureTables();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const { courseId = '', email = '', confirm = '' } = await req.json().catch(() => ({})) as any;
      if (!courseId || !email || !SAFE(courseId) || !SAFE(email)) return bad(400, 'courseId and email required');
      if (confirm !== 'REMOVE') return bad(400, 'Confirmation required.');
      if (ARCHIVED_COURSES[courseId]) return bad(423, 'This course has ended and is archived.');
      try { await studentCoursesTable().getEntity(email, courseId); } catch { return bad(404, 'Student is not enrolled in this course.'); }

      let username = '';
      try { username = (await usersTable().getEntity<any>('users', email)).username ?? ''; } catch { /* keep */ }
      if (username && (await usersTable().getEntity<any>('users', email).catch(() => null))?.role === 'instructor') return bad(400, 'Instructor accounts cannot be removed here.');

      const removed: Record<string, number> = {};
      // Grades (manual) for this course
      removed.grades = await deleteWhere(studentGradesTable(), `PartitionKey eq '${email}'`, e => !String(e.rowKey).startsWith(`${courseId}:`));
      // Quiz submissions for this course's quizzes
      const quizIds: string[] = [];
      for await (const q of quizzesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) quizIds.push(q.rowKey as string);
      removed.quizSubmissions = 0;
      for (const qid of quizIds) removed.quizSubmissions += await tryDelete(quizSubmissionsTable(), email, qid);
      // Assignment submissions for this course's assignments
      removed.assignmentSubmissions = 0;
      for await (const a of assignmentsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
        removed.assignmentSubmissions += await tryDelete(assignmentSubmissionsTable(), a.rowKey as string, email);
      }
      // Extra points
      removed.points = username ? await deleteWhere(pointEventsTable(), `PartitionKey eq '${courseId}' and studentUsername eq '${username.replace(/'/g, "''")}'`) : 0;
      // Attendance records + failed attempts
      removed.attendance = 0;
      try {
        for (const s of await listSessions(courseId)) {
          removed.attendance += await tryDelete(attendanceRecordsTable(), recordsPk(courseId, s.sessionId), email);
          await tryDelete(attendanceRecordsTable(), failsPk(courseId, s.sessionId), email);
        }
      } catch { /* no attendance in this course */ }
      // Lab pod assignment (current + legacy)
      removed.labPod = await tryDelete(labAssignmentsV2Table(), courseId, email) + await tryDelete(podAssignmentsTable(), courseId, email);
      // Final project group membership
      removed.groups = 0;
      for await (const g of finalProjectGroupsTable().listEntities<any>({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
        let members: string[] = [];
        try { members = JSON.parse(g.membersJson ?? '[]'); } catch { continue; }
        if (members.includes(email)) {
          await finalProjectGroupsTable().updateEntity({ partitionKey: courseId, rowKey: g.rowKey, membersJson: JSON.stringify(members.filter(m => m !== email)) }, 'Merge');
          removed.groups++;
        }
      }
      // Live question responses, lab guide progress, pizza RSVPs
      const childPks = async (table: string, prefix: string) => {
        const pks: string[] = [];
        for await (const e of getTableClient(table).listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) pks.push(`${prefix}:${e.rowKey as string}`);
        return pks;
      };
      removed.liveQuestionResponses = 0;
      try { for (const pk of await childPks('LiveQuestions', courseId)) removed.liveQuestionResponses += await tryDelete(getTableClient('LiveQuestionResponses'), pk, email); } catch { /* none */ }
      removed.labGuideProgress = 0;
      try { for (const pk of await childPks('LabGuides', courseId)) removed.labGuideProgress += await tryDelete(getTableClient('LabGuideProgress'), pk, email); } catch { /* none */ }
      removed.pizza = 0;
      try {
        const ev = await getTableClient('PizzaEvents').getEntity<any>(courseId, 'event');
        removed.pizza = await tryDelete(getTableClient('PizzaRsvps'), `${courseId}:${Number(ev.eventVersion ?? 1)}`, email);
      } catch { /* none */ }

      // Enrollment itself
      await studentCoursesTable().deleteEntity(email, courseId);

      // No courses left → remove the login account too
      let accountDeleted = false;
      let remaining = 0;
      for await (const _ of studentCoursesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${email}'` } })) remaining++;
      if (remaining === 0) {
        await deleteWhere(usernameIndexTable(), `email eq '${email}'`);
        await deleteWhere(sessionsTable(), `PartitionKey eq 'sessions' and email eq '${email}'`);
        await usersTable().deleteEntity('users', email).catch(() => {});
        accountDeleted = true;
      }
      return { status: 200, jsonBody: { ok: true, removed, accountDeleted, otherCourses: remaining } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});
