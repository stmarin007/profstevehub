/**
 * Attendance (ADDITIVE feature) — currently enabled ONLY for ITSY 1371 (sec-os1-f26).
 *
 * Storage
 *   AttendanceSessions  PK = courseId               RK = sessionId
 *       date (YYYY-MM-DD, America/Chicago), label, code, status ('open'|'closed'),
 *       openedAt, closedAt, openedBy, instructorIp
 *   AttendanceRecords   PK = `${courseId}:${sessionId}`   RK = email
 *       status ('present'|'absent'|'excused'), checkedInAt, ip, source ('student'|'instructor'), updatedAt
 *   AttendanceRecords   PK = `${courseId}:${sessionId}:fails`  RK = email
 *       count — wrong-code attempts (lockout after MAX_ATTEMPTS)
 *
 * Grading rule (used by student-grades + instructor-grades):
 *   A session counts for a student once it is CLOSED (or while open, if the student is
 *   already present/excused). Present = 1 pt, Absent = 0 pt, Excused = not counted.
 */
import { HttpRequest } from '@azure/functions';
import { getTableClient } from './db';

export const ATTENDANCE_COURSES = new Set(['sec-os1-f26']);
export const MAX_ATTEMPTS = 5;

export const attendanceSessionsTable = () => getTableClient('AttendanceSessions');
export const attendanceRecordsTable  = () => getTableClient('AttendanceRecords');

export type AttStatus = 'present' | 'absent' | 'excused';

export interface AttSession {
  sessionId: string;
  date: string;
  label: string;
  code: string;
  status: 'open' | 'closed';
  openedAt: string;
  closedAt: string | null;
  instructorIp: string;
}

export interface AttRecord {
  status: AttStatus;
  checkedInAt: string | null;
  ip: string;
  source: 'student' | 'instructor';
  updatedAt: string;
}

export const recordsPk = (courseId: string, sessionId: string) => `${courseId}:${sessionId}`;
export const failsPk   = (courseId: string, sessionId: string) => `${courseId}:${sessionId}:fails`;

/** Best-effort client IP behind Azure Static Web Apps / Front Door. */
export function getClientIp(req: HttpRequest): string {
  const raw =
    req.headers.get('x-azure-clientip') ||
    req.headers.get('x-client-ip') ||
    (req.headers.get('x-forwarded-for') ?? '').split(',')[0] ||
    '';
  let ip = raw.trim();
  const v4port = ip.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  if (v4port) ip = v4port[1];
  const v6port = ip.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (v6port) ip = v6port[1];
  return ip;
}

/** Today's date + friendly label in course time (America/Chicago). */
export function courseToday(): { date: string; label: string } {
  const now = new Date();
  const parts: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)) parts[p.type] = p.value;
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  const label = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric',
  }).format(now);
  return { date, label };
}

export async function listSessions(courseId: string): Promise<AttSession[]> {
  const out: AttSession[] = [];
  for await (const e of attendanceSessionsTable().listEntities<any>({
    queryOptions: { filter: `PartitionKey eq '${courseId}'` },
  })) {
    out.push({
      sessionId: e.rowKey as string,
      date: e.date ?? '',
      label: e.label ?? '',
      code: e.code ?? '',
      status: e.status === 'open' ? 'open' : 'closed',
      openedAt: e.openedAt ?? '',
      closedAt: e.closedAt ?? null,
      instructorIp: e.instructorIp ?? '',
    });
  }
  out.sort((a, b) => (a.openedAt < b.openedAt ? -1 : a.openedAt > b.openedAt ? 1 : 0));
  return out;
}

export async function listRecords(courseId: string, sessionId: string): Promise<Record<string, AttRecord>> {
  const out: Record<string, AttRecord> = {};
  for await (const e of attendanceRecordsTable().listEntities<any>({
    queryOptions: { filter: `PartitionKey eq '${recordsPk(courseId, sessionId)}'` },
  })) {
    out[e.rowKey as string] = {
      status: (['present', 'absent', 'excused'].includes(e.status) ? e.status : 'absent') as AttStatus,
      checkedInAt: e.checkedInAt ?? null,
      ip: e.ip ?? '',
      source: e.source === 'instructor' ? 'instructor' : 'student',
      updatedAt: e.updatedAt ?? '',
    };
  }
  return out;
}

export interface AttendanceData {
  sessions: AttSession[];
  records: Record<string, Record<string, AttRecord>>; // sessionId → email → record
}

export async function loadAttendance(courseId: string): Promise<AttendanceData> {
  const sessions = await listSessions(courseId);
  const records: AttendanceData['records'] = {};
  await Promise.all(sessions.map(async s => { records[s.sessionId] = await listRecords(courseId, s.sessionId); }));
  return { sessions, records };
}

export interface StudentAttendance {
  present: number;
  absent: number;
  excused: number;
  counted: number; // present + absent
  pct: number | null;
  items: { sessionId: string; date: string; label: string; status: AttStatus | 'pending' }[];
}

/** Per-student summary using the grading rule described at the top of this file. */
export function summarize(data: AttendanceData, email: string): StudentAttendance {
  let present = 0, absent = 0, excused = 0;
  const items: StudentAttendance['items'] = [];
  for (const s of data.sessions) {
    const rec = data.records[s.sessionId]?.[email];
    let status: AttStatus | 'pending';
    if (rec?.status === 'present') status = 'present';
    else if (rec?.status === 'excused') status = 'excused';
    else if (s.status === 'open') status = 'pending';
    else status = 'absent';
    if (status === 'present') present++;
    else if (status === 'absent') absent++;
    else if (status === 'excused') excused++;
    items.push({ sessionId: s.sessionId, date: s.date, label: s.label, status });
  }
  const counted = present + absent;
  return { present, absent, excused, counted, pct: counted > 0 ? Math.round((present / counted) * 1000) / 10 : null, items };
}
