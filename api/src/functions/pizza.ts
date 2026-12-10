/**
 * End-of-Course Pizza RSVP (ADDITIVE). One celebration per course; every non-archived course.
 * Completely separate from grades, points and attendance.
 *
 * Storage
 *   PizzaEvents  PK = courseId  RK = 'event'
 *       startsAtLocal (YYYY-MM-DDTHH:mm, America/Chicago), closesAtLocal (optional; default = 1h before start),
 *       note, status ('draft'|'open'|'closed'), createdAt, updatedAt, eventVersion (bumped on reset)
 *   PizzaRsvps   PK = `${courseId}:${eventVersion}`  RK = email
 *       answer ('yes'|'no'), dietaryJson, note, answeredAt, updatedAt, popupShows, popupFirstShownDay
 *
 * Instructor
 *   GET  /api/instructor/pizza?courseId=
 *   POST /api/instructor/pizza/save    { courseId, startsAtLocal, closesAtLocal?, note }
 *   POST /api/instructor/pizza/status  { courseId, status: 'draft'|'open'|'closed' }
 *   POST /api/instructor/pizza/reset   { courseId }   → removes the event and all answers
 * Student
 *   GET  /api/student/pizza?courseId=
 *   POST /api/student/pizza/respond    { courseId, answer, dietary[], note }
 *   POST /api/student/pizza/popup-seen { courseId }
 */
import { app, HttpRequest, HttpResponseInit } from '@azure/functions';
import { ensureTables, getTableClient, studentCoursesTable, usersTable } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { ARCHIVED_COURSES } from '../lib/archive';
import { parseCourseTime } from '../lib/time';

const COURSE_ID_RE = /^sec-[a-z0-9-]{2,40}$/;
const enabled = (courseId: string) => COURSE_ID_RE.test(courseId) && !ARCHIVED_COURSES[courseId];
const LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
export const DIETARY_OPTIONS = ['none', 'vegetarian', 'vegan', 'gluten-free', 'dairy-free', 'halal', 'kosher', 'nut-allergy', 'other'];
const HIDE_AFTER_START_MS = 3 * 60 * 60 * 1000; // card disappears 3h after the party starts

const eventsTable = () => getTableClient('PizzaEvents');
const rsvpsTable  = () => getTableClient('PizzaRsvps');
const bad = (status: number, error: string): HttpResponseInit => ({ status, jsonBody: { error } });

let ready = false;
async function ensurePizzaTables() {
  await ensureTables();
  if (ready) return;
  for (const t of ['PizzaEvents', 'PizzaRsvps']) {
    try { await getTableClient(t).createTable(); } catch (e: any) { if (e?.statusCode !== 409) throw e; }
  }
  ready = true;
}

const fmtFull = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const fmtDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' });
const label = (ms: number) => (Number.isFinite(ms) ? fmtFull.format(new Date(ms)).replace(/, (\d)/, ' · $1').replace(' at ', ' · ') : '');
const courseDay = (ms: number) => fmtDay.format(new Date(ms)); // YYYY-MM-DD in Central

interface PizzaEvent {
  startsAtLocal: string; closesAtLocal: string; note: string; status: 'draft' | 'open' | 'closed';
  createdAt: string; updatedAt: string; eventVersion: number;
  startsMs: number; closesMs: number;
}

async function getEvent(courseId: string): Promise<PizzaEvent | null> {
  try {
    const e = await eventsTable().getEntity<any>(courseId, 'event');
    const startsMs = parseCourseTime(e.startsAtLocal);
    const closesMs = e.closesAtLocal ? parseCourseTime(e.closesAtLocal) : startsMs - 60 * 60 * 1000;
    return {
      startsAtLocal: e.startsAtLocal ?? '', closesAtLocal: e.closesAtLocal ?? '', note: e.note ?? '',
      status: ['draft', 'open', 'closed'].includes(e.status) ? e.status : 'draft',
      createdAt: e.createdAt ?? '', updatedAt: e.updatedAt ?? '', eventVersion: Number(e.eventVersion ?? 1),
      startsMs, closesMs,
    };
  } catch { return null; }
}
const rpk = (courseId: string, ev: PizzaEvent) => `${courseId}:${ev.eventVersion}`;
/** Accepting answers right now? */
const isAccepting = (ev: PizzaEvent, now = Date.now()) => ev.status === 'open' && now < ev.closesMs;

function publicEvent(ev: PizzaEvent) {
  const now = Date.now();
  return {
    startsAtLocal: ev.startsAtLocal, startsLabel: label(ev.startsMs),
    closesLabel: label(ev.closesMs), closesDefault: !ev.closesAtLocal,
    note: ev.note, status: ev.status, accepting: isAccepting(ev, now),
    updatedAt: ev.updatedAt,
  };
}

async function instructor(req: HttpRequest) { const u = await getSessionUser(req); return u?.role === 'instructor' ? u : null; }
async function enrolled(email: string, courseId: string) {
  try { const e = await studentCoursesTable().getEntity<any>(email, courseId); return e?.status !== 'dropped'; } catch { return false; }
}
const parseList = (s: unknown): string[] => { try { const v = JSON.parse(String(s ?? '[]')); return Array.isArray(v) ? v : []; } catch { return []; } };

// ── Instructor: event + headcount ───────────────────────────────────────────
app.http('instructor-pizza', {
  methods: ['GET'], authLevel: 'anonymous', route: 'instructor/pizza',
  handler: async (req) => {
    try {
      await ensurePizzaTables();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const courseId = req.query.get('courseId') ?? '';
      if (!enabled(courseId)) return { status: 200, jsonBody: { enabled: false } };
      const ev = await getEvent(courseId);
      if (!ev) return { status: 200, jsonBody: { enabled: true, event: null } };

      const answers: Record<string, any> = {};
      for await (const r of rsvpsTable().listEntities<any>({ queryOptions: { filter: `PartitionKey eq '${rpk(courseId, ev)}'` } })) {
        if (r.answer === 'yes' || r.answer === 'no') answers[r.rowKey as string] = r;
      }
      const people: any[] = [];
      for await (const sc of studentCoursesTable().listEntities({ queryOptions: { filter: `RowKey eq '${courseId}'` } })) {
        if ((sc as any).status === 'dropped') continue; // dropped students are excluded from the headcount
        const email = sc.partitionKey as string;
        let firstName = email, lastName = '', role = 'student';
        try { const u = await usersTable().getEntity<any>('users', email); firstName = u.firstName ?? email; lastName = u.lastName ?? ''; role = u.role ?? 'student'; } catch { /* keep */ }
        if (role === 'instructor') continue;
        const a = answers[email];
        people.push({
          email, firstName, lastName,
          answer: a?.answer ?? null, dietary: parseList(a?.dietaryJson), note: a?.note ?? '',
          answeredAt: a?.updatedAt ?? a?.answeredAt ?? '',
        });
      }
      people.sort((x, y) => `${x.lastName} ${x.firstName}`.localeCompare(`${y.lastName} ${y.firstName}`));
      const dietarySummary: Record<string, number> = {};
      for (const p of people) if (p.answer === 'yes') for (const d of p.dietary) if (d !== 'none') dietarySummary[d] = (dietarySummary[d] ?? 0) + 1;
      return {
        status: 200,
        jsonBody: {
          enabled: true,
          event: { ...publicEvent(ev), closesAtLocal: ev.closesAtLocal, createdAt: ev.createdAt },
          counts: { yes: people.filter(p => p.answer === 'yes').length, no: people.filter(p => p.answer === 'no').length, none: people.filter(p => !p.answer).length, total: people.length },
          dietarySummary, people,
        },
      };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor: create / edit ───────────────────────────────────────────────
app.http('instructor-pizza-save', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/pizza/save',
  handler: async (req) => {
    try {
      await ensurePizzaTables();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const b = await req.json().catch(() => ({})) as any;
      const courseId = String(b.courseId ?? '');
      if (!enabled(courseId)) return bad(400, 'Pizza RSVPs are not available for this course.');
      const startsAtLocal = String(b.startsAtLocal ?? '');
      const closesAtLocal = String(b.closesAtLocal ?? '');
      if (!LOCAL_RE.test(startsAtLocal)) return bad(400, 'Pick the party date and time.');
      if (closesAtLocal && !LOCAL_RE.test(closesAtLocal)) return bad(400, 'Invalid RSVP close time.');
      const startsMs = parseCourseTime(startsAtLocal);
      if (closesAtLocal && parseCourseTime(closesAtLocal) > startsMs) return bad(400, 'RSVPs must close before the party starts.');
      const now = new Date().toISOString();
      const existing = await getEvent(courseId);
      await eventsTable().upsertEntity({
        partitionKey: courseId, rowKey: 'event',
        startsAtLocal, closesAtLocal, note: String(b.note ?? '').slice(0, 200),
        status: existing?.status ?? 'draft', createdAt: existing?.createdAt ?? now, updatedAt: now,
        eventVersion: existing?.eventVersion ?? 1,
      }, 'Replace');
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor: open / close / back to draft ────────────────────────────────
app.http('instructor-pizza-status', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/pizza/status',
  handler: async (req) => {
    try {
      await ensurePizzaTables();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const { courseId = '', status = '' } = await req.json().catch(() => ({})) as any;
      if (!enabled(courseId)) return bad(400, 'Pizza RSVPs are not available for this course.');
      if (!['draft', 'open', 'closed'].includes(status)) return bad(400, 'Invalid status');
      if (!await getEvent(courseId)) return bad(404, 'Set the party date and time first.');
      await eventsTable().updateEntity({ partitionKey: courseId, rowKey: 'event', status }, 'Merge');
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor: reset (remove event + answers) ──────────────────────────────
app.http('instructor-pizza-reset', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/pizza/reset',
  handler: async (req) => {
    try {
      await ensurePizzaTables();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const { courseId = '' } = await req.json().catch(() => ({})) as any;
      if (!enabled(courseId)) return bad(400, 'Invalid course');
      const ev = await getEvent(courseId);
      if (ev) {
        const rows: string[] = [];
        for await (const r of rsvpsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${rpk(courseId, ev)}'` } })) rows.push(r.rowKey as string);
        for (const rk of rows) await rsvpsTable().deleteEntity(rpk(courseId, ev), rk).catch(() => {});
        await eventsTable().deleteEntity(courseId, 'event').catch(() => {});
      }
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Student: event + my answer + whether to show the pop-up ─────────────────
app.http('student-pizza', {
  methods: ['GET'], authLevel: 'anonymous', route: 'student/pizza',
  handler: async (req) => {
    try {
      await ensurePizzaTables();
      const user = await getSessionUser(req);
      if (!user) return bad(401, 'Not authenticated');
      const courseId = req.query.get('courseId') ?? '';
      if (!enabled(courseId) || user.role === 'instructor' || !await enrolled(user.email, courseId)) return { status: 200, jsonBody: { event: null } };
      const ev = await getEvent(courseId);
      const now = Date.now();
      // Never visible in draft, and gone a few hours after the party starts
      if (!ev || ev.status === 'draft' || now > ev.startsMs + HIDE_AFTER_START_MS) return { status: 200, jsonBody: { event: null } };

      let r: any = null;
      try { r = await rsvpsTable().getEntity<any>(rpk(courseId, ev), user.email); } catch { /* none */ }
      const answer = r?.answer === 'yes' || r?.answer === 'no' ? r.answer : null;
      const shows = Number(r?.popupShows ?? 0);
      // Pop-up: once; if still unanswered, once more on a later day (Central Time)
      const showPopup = isAccepting(ev, now) && !answer &&
        (shows === 0 || (shows === 1 && !!r?.popupFirstShownDay && courseDay(now) > r.popupFirstShownDay));
      const updatedSinceAnswer = !!answer && !!ev.updatedAt && !!r?.updatedAt && ev.updatedAt > r.updatedAt;
      return {
        status: 200,
        jsonBody: {
          event: publicEvent(ev),
          rsvp: answer ? { answer, dietary: parseList(r.dietaryJson), note: r.note ?? '', updatedAt: r.updatedAt ?? '' } : null,
          showPopup, updatedSinceAnswer,
        },
      };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Student: answer / change answer ─────────────────────────────────────────
app.http('student-pizza-respond', {
  methods: ['POST'], authLevel: 'anonymous', route: 'student/pizza/respond',
  handler: async (req) => {
    try {
      await ensurePizzaTables();
      const user = await getSessionUser(req);
      if (!user) return bad(401, 'Not authenticated');
      const b = await req.json().catch(() => ({})) as any;
      const courseId = String(b.courseId ?? '');
      if (!enabled(courseId) || !await enrolled(user.email, courseId)) return bad(403, 'Not available.');
      const ev = await getEvent(courseId);
      if (!ev || !isAccepting(ev)) return bad(409, 'RSVPs are closed.');
      const answer = b.answer === 'yes' ? 'yes' : b.answer === 'no' ? 'no' : '';
      if (!answer) return bad(400, 'Choose yes or no.');
      const dietary = answer === 'yes' && Array.isArray(b.dietary) ? [...new Set((b.dietary as any[]).map(String).filter(d => DIETARY_OPTIONS.includes(d)))] : [];
      const note = answer === 'yes' ? String(b.note ?? '').trim().slice(0, 150) : '';
      const now = new Date().toISOString();
      let prev: any = null;
      try { prev = await rsvpsTable().getEntity<any>(rpk(courseId, ev), user.email); } catch { /* new */ }
      await rsvpsTable().upsertEntity({
        partitionKey: rpk(courseId, ev), rowKey: user.email,
        answer, dietaryJson: JSON.stringify(dietary), note,
        answeredAt: prev?.answeredAt || now, updatedAt: now,
        popupShows: Number(prev?.popupShows ?? 0), popupFirstShownDay: prev?.popupFirstShownDay ?? '',
      }, 'Replace');
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Student: pop-up was shown ───────────────────────────────────────────────
app.http('student-pizza-popup-seen', {
  methods: ['POST'], authLevel: 'anonymous', route: 'student/pizza/popup-seen',
  handler: async (req) => {
    try {
      await ensurePizzaTables();
      const user = await getSessionUser(req);
      if (!user) return bad(401, 'Not authenticated');
      const { courseId = '' } = await req.json().catch(() => ({})) as any;
      if (!enabled(courseId) || !await enrolled(user.email, courseId)) return bad(403, 'Not available.');
      const ev = await getEvent(courseId);
      if (!ev) return { status: 200, jsonBody: { ok: true } };
      let prev: any = null;
      try { prev = await rsvpsTable().getEntity<any>(rpk(courseId, ev), user.email); } catch { /* new */ }
      await rsvpsTable().upsertEntity({
        partitionKey: rpk(courseId, ev), rowKey: user.email,
        popupShows: Number(prev?.popupShows ?? 0) + 1,
        popupFirstShownDay: prev?.popupFirstShownDay || courseDay(Date.now()),
      }, 'Merge');
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});
