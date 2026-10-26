import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import {
  ensureTables,
  finalProjectGroupsTable,
  finalProjectPresentationSlotsTable,
  studentCoursesTable,
  usersTable,
} from '../lib/db';
import { getSessionUser } from '../lib/auth';

/**
 * Final Project — Presentation slot booking (ADDITIVE feature).
 *
 * Storage: FinalProjectPresentationSlots
 *   PK = courseId
 *   RK = 'slot-01' … 'slot-09'   → one row per CLAIMED slot (row absent = available)
 *   RK = 'group-<groupId>'        → lock row guaranteeing one slot per group
 *
 * Both rows are created with createEntity (fails with 409 if it already exists),
 * so two groups can never hold the same slot and one group can never hold two slots,
 * even if members click at the same moment.
 *
 * Does NOT modify groups, evaluations, configs, or templates.
 */

// ── Schedule configuration ────────────────────────────────────────────────────
// Only courses listed here have presentation booking. Others return { enabled: false }.
interface SlotDef { slotId: string; label: string; endLabel: string; day?: string; }
interface Schedule { dateLabel: string; durationMinutes: number; slots: SlotDef[]; }

function fmt(totalMinutes: number): string {
  const h24 = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  const h12 = ((h24 + 11) % 12) + 1;
  return `${h12}:${String(m).padStart(2, '0')} ${h24 >= 12 ? 'PM' : 'AM'}`;
}

function buildSchedule(dateLabel: string, startMinutes: number, duration: number, count: number, day?: string, firstIndex = 1): Schedule {
  const slots: SlotDef[] = [];
  for (let i = 0; i < count; i++) {
    const start = startMinutes + i * duration;
    slots.push({
      slotId: `slot-${String(firstIndex + i).padStart(2, '0')}`,
      label: fmt(start),
      endLabel: fmt(start + duration),
      ...(day ? { day } : {}),
    });
  }
  return { dateLabel, durationMinutes: duration, slots };
}

/** Multi-day schedule: each day keeps its own label; slot IDs continue across days. */
function buildMultiDay(dateLabel: string, duration: number, days: { day: string; startMinutes: number; count: number }[]): Schedule {
  const slots: SlotDef[] = [];
  for (const d of days) slots.push(...buildSchedule(dateLabel, d.startMinutes, duration, d.count, d.day, slots.length + 1).slots);
  return { dateLabel, durationMinutes: duration, slots };
}

const SCHEDULES: Record<string, Schedule> = {
  // ITSY 2301 — Thursday Oct 15, 6:00 PM → 8:40 PM (last slot), 20 min each = 9 slots
  'sec-ns1-f26': buildSchedule('Thursday, October 15, 2026', 18 * 60, 20, 9),
  // CYBR 4310 — Saturday Dec 12, 30 min each: 1:00, 1:30, 2:00, 2:30 PM (4 groups)
  'sec-cy1-f26': buildSchedule('Saturday, December 12, 2026', 13 * 60, 30, 4),
  // ITSY 1371 — Tue Dec 8 + Thu Dec 10, 30 min each from 6:00 PM (6:00 … 8:30 PM) on both days
  'sec-os1-f26': buildMultiDay('Tuesday, December 8 & Thursday, December 10, 2026 · IT306', 30, [
    { day: 'Tue, Dec 8',  startMinutes: 18 * 60, count: 6 },
    { day: 'Thu, Dec 10', startMinutes: 18 * 60, count: 6 },
  ]),
};

// ── Helpers ───────────────────────────────────────────────────────────────────
const slotsTable = () => finalProjectPresentationSlotsTable();

async function findActiveGroupForStudent(courseId: string, email: string): Promise<any | null> {
  for await (const g of finalProjectGroupsTable().listEntities({
    queryOptions: { filter: `PartitionKey eq '${courseId}' and status eq 'active'` },
  })) {
    const members: string[] = JSON.parse((g as any).membersJson ?? '[]');
    if (members.includes(email)) return g;
  }
  return null;
}

async function displayName(email: string): Promise<string> {
  try {
    const u = await usersTable().getEntity<any>('users', email);
    return `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || email;
  } catch { return email; }
}

async function loadClaims(courseId: string): Promise<{ slotRows: Map<string, any>; groupLocks: Map<string, any> }> {
  const slotRows = new Map<string, any>();
  const groupLocks = new Map<string, any>();
  for await (const e of slotsTable().listEntities({
    queryOptions: { filter: `PartitionKey eq '${courseId}'` },
  })) {
    const rk = e.rowKey as string;
    if (rk.startsWith('slot-')) slotRows.set(rk, e);
    else if (rk.startsWith('group-')) groupLocks.set(rk.slice('group-'.length), e);
  }
  return { slotRows, groupLocks };
}

async function safeDelete(pk: string, rk: string) {
  try { await slotsTable().deleteEntity(pk, rk); } catch { /* already gone */ }
}

/** Creates group lock + slot row atomically-enough. Returns null on success or an error message. */
async function claimSlot(
  courseId: string, slotId: string, groupId: string, groupName: string,
  claimedByEmail: string, claimedByName: string, assignedByInstructor: boolean,
): Promise<{ status: number; error: string } | null> {
  const now = new Date().toISOString();
  // 1. Lock the group (one slot per group)
  try {
    await slotsTable().createEntity({ partitionKey: courseId, rowKey: `group-${groupId}`, slotId, claimedAt: now });
  } catch (e: any) {
    if (e?.statusCode === 409) return { status: 409, error: 'Your group already has a presentation slot.' };
    throw e;
  }
  // 2. Claim the slot (one group per slot)
  try {
    await slotsTable().createEntity({
      partitionKey: courseId, rowKey: slotId,
      groupId, groupName, claimedByEmail, claimedByName,
      claimedAt: now, assignedByInstructor,
    });
  } catch (e: any) {
    await safeDelete(courseId, `group-${groupId}`); // roll back group lock
    if (e?.statusCode === 409) return { status: 409, error: 'That slot was just taken by another group. Please choose a different slot.' };
    throw e;
  }
  return null;
}

// ── GET /api/student/final-project/slots?courseId=X ──────────────────────────
app.http('student-final-project-slots-get', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'student/final-project/slots',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };

      const courseId = req.query.get('courseId') ?? '';
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

      const schedule = SCHEDULES[courseId];
      if (!schedule) return { status: 200, jsonBody: { enabled: false } };

      if (user.role !== 'instructor') {
        try { await studentCoursesTable().getEntity(user.email, courseId); }
        catch { return { status: 403, jsonBody: { error: 'Not enrolled in this course' } }; }
      }

      const group = await findActiveGroupForStudent(courseId, user.email);
      const { slotRows } = await loadClaims(courseId);

      let mySlot: any = null;
      const slots = schedule.slots.map(s => {
        const row = slotRows.get(s.slotId);
        const mine = !!(row && group && row.groupId === group.rowKey);
        if (mine) {
          mySlot = {
            slotId: s.slotId, label: s.label, endLabel: s.endLabel, day: s.day ?? '',
            claimedByName: row.claimedByName ?? '',
            claimedAt: row.claimedAt ?? '',
            assignedByInstructor: row.assignedByInstructor === true,
          };
        }
        // Other groups' identities are NOT exposed to students — only "taken"
        return { slotId: s.slotId, label: s.label, endLabel: s.endLabel, day: s.day ?? '', taken: !!row, mine };
      });

      return {
        status: 200,
        jsonBody: {
          enabled: true,
          dateLabel: schedule.dateLabel,
          durationMinutes: schedule.durationMinutes,
          group: group ? { groupId: group.rowKey, name: (group as any).name } : null,
          mySlot,
          slots,
        },
      };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});

// ── POST /api/student/final-project/slots/claim  { courseId, slotId } ─────────
app.http('student-final-project-slots-claim', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'student/final-project/slots/claim',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };

      const { courseId, slotId } = (await req.json()) as { courseId?: string; slotId?: string };
      if (!courseId || !slotId) return { status: 400, jsonBody: { error: 'courseId and slotId required' } };

      const schedule = SCHEDULES[courseId];
      if (!schedule) return { status: 400, jsonBody: { error: 'Presentation booking is not enabled for this course.' } };
      if (!schedule.slots.some(s => s.slotId === slotId)) return { status: 400, jsonBody: { error: 'Invalid slot.' } };

      try { await studentCoursesTable().getEntity(user.email, courseId); }
      catch { return { status: 403, jsonBody: { error: 'Not enrolled in this course' } }; }

      const group = await findActiveGroupForStudent(courseId, user.email);
      if (!group) return { status: 400, jsonBody: { error: 'You must be assigned to a group before choosing a slot.' } };

      const err = await claimSlot(
        courseId, slotId, group.rowKey as string, (group as any).name ?? '',
        user.email, await displayName(user.email), false,
      );
      if (err) return { status: err.status, jsonBody: { error: err.error } };

      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});

// ── GET /api/instructor/final-project/slots?courseId=X ───────────────────────
app.http('instructor-final-project-slots-get', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'instructor/final-project/slots',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      const courseId = req.query.get('courseId') ?? '';
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

      const schedule = SCHEDULES[courseId];
      if (!schedule) return { status: 200, jsonBody: { enabled: false } };

      const { slotRows, groupLocks } = await loadClaims(courseId);

      const slots = schedule.slots.map(s => {
        const row = slotRows.get(s.slotId);
        return {
          slotId: s.slotId, label: s.label, endLabel: s.endLabel, day: s.day ?? '',
          taken: !!row,
          groupId: row?.groupId ?? null,
          groupName: row?.groupName ?? null,
          claimedByName: row?.claimedByName ?? null,
          claimedByEmail: row?.claimedByEmail ?? null,
          claimedAt: row?.claimedAt ?? null,
          assignedByInstructor: row?.assignedByInstructor === true,
        };
      });

      const groups: { groupId: string; name: string; slotId: string | null }[] = [];
      for await (const g of finalProjectGroupsTable().listEntities({
        queryOptions: { filter: `PartitionKey eq '${courseId}' and status eq 'active'` },
      })) {
        groups.push({
          groupId: g.rowKey as string,
          name: (g as any).name ?? '',
          slotId: groupLocks.get(g.rowKey as string)?.slotId ?? null,
        });
      }
      groups.sort((a, b) => a.name.localeCompare(b.name));

      return { status: 200, jsonBody: { enabled: true, dateLabel: schedule.dateLabel, durationMinutes: schedule.durationMinutes, slots, groups } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});

// ── POST /api/instructor/final-project/slots/release  { courseId, slotId } ────
app.http('instructor-final-project-slots-release', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/final-project/slots/release',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      const { courseId, slotId } = (await req.json()) as { courseId?: string; slotId?: string };
      if (!courseId || !slotId) return { status: 400, jsonBody: { error: 'courseId and slotId required' } };

      let row: any;
      try { row = await slotsTable().getEntity(courseId, slotId); }
      catch { return { status: 404, jsonBody: { error: 'Slot is not currently claimed.' } }; }

      await safeDelete(courseId, slotId);
      if (row.groupId) await safeDelete(courseId, `group-${row.groupId}`);

      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});

// ── POST /api/instructor/final-project/slots/assign  { courseId, slotId, groupId } ─
// Moves a group into an available slot (releasing its previous slot, if any).
app.http('instructor-final-project-slots-assign', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/final-project/slots/assign',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      const { courseId, slotId, groupId } = (await req.json()) as { courseId?: string; slotId?: string; groupId?: string };
      if (!courseId || !slotId || !groupId) return { status: 400, jsonBody: { error: 'courseId, slotId and groupId required' } };

      const schedule = SCHEDULES[courseId];
      if (!schedule || !schedule.slots.some(s => s.slotId === slotId))
        return { status: 400, jsonBody: { error: 'Invalid slot.' } };

      let group: any;
      try { group = await finalProjectGroupsTable().getEntity(courseId, groupId); }
      catch { return { status: 404, jsonBody: { error: 'Group not found' } }; }
      if ((group as any).status !== 'active') return { status: 400, jsonBody: { error: 'Group is not active' } };

      // Target slot must be free
      try {
        await slotsTable().getEntity(courseId, slotId);
        return { status: 409, jsonBody: { error: 'That slot is already taken. Release it first.' } };
      } catch { /* free — continue */ }

      // Release the group's current slot, if any
      try {
        const lock: any = await slotsTable().getEntity(courseId, `group-${groupId}`);
        if (lock.slotId) await safeDelete(courseId, lock.slotId);
        await safeDelete(courseId, `group-${groupId}`);
      } catch { /* group had no slot */ }

      const err = await claimSlot(
        courseId, slotId, groupId, (group as any).name ?? '',
        user.email, 'Instructor', true,
      );
      if (err) return { status: err.status, jsonBody: { error: err.error } };

      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
