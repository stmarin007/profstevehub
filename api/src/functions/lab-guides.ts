/**
 * Lab Guides (ADDITIVE, read-only learning guides — no grading).
 * Enabled for EVERY course (current and future) except archived ones (see lib/archive.ts).
 * Each guide may also have an INSTRUCTOR version — stored separately and only ever served
 * through instructor-only endpoints (never through the student endpoints).
 * Completely separate from Assignments and Lab Pods — touches neither.
 *
 * Storage
 *   LabGuides         PK = courseId                       RK = guideId
 *       title, subtitle, published ('true'|'false'), moduleCount, modulesJson (id/label/group/num),
 *       blobName, createdAt, updatedAt, createdBy
 *   Blob "lab-guides"  {courseId}/{guideId}.json  → { css, sections:[{ id,label,group,num,html }] }
 *       (HTML is sanitized + CSS scoped in the admin browser at upload; sanitized again on render)
 *   LabGuideProgress  PK = `${courseId}:${guideId}`        RK = email
 *       completedJson (array of section ids), updatedAt
 *
 * Instructor
 *   GET  /api/instructor/lab-guides?courseId=
 *   POST /api/instructor/lab-guides/save     { courseId, guideId?, title, subtitle, modules, content:{css,sections}, published }
 *   POST /api/instructor/lab-guides/update   { courseId, guideId, title?, subtitle?, published? }
 *   POST /api/instructor/lab-guides/delete   { courseId, guideId }
 *   GET  /api/instructor/lab-guides/progress?courseId=&guideId=
 *   POST /api/instructor/lab-guides/save-instructor    { courseId, guideId, content:{css,sections} }
 *   POST /api/instructor/lab-guides/delete-instructor  { courseId, guideId }
 *   GET  /api/instructor/lab-guides/instructor-content?courseId=&guideId=
 * Student (instructors may preview)
 *   GET  /api/student/lab-guides?courseId=
 *   GET  /api/student/lab-guides/content?courseId=&guideId=
 *   POST /api/student/lab-guides/progress    { courseId, guideId, sectionId, done }
 */
import { app, HttpRequest, HttpResponseInit } from '@azure/functions';
import { randomUUID } from 'crypto';
import { BlobServiceClient } from '@azure/storage-blob';
import { ensureTables, getTableClient, studentCoursesTable, usersTable } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { ARCHIVED_COURSES } from '../lib/archive';

/** Any well-formed course id that is not archived (so new courses work automatically). */
const COURSE_ID_RE = /^sec-[a-z0-9-]{2,40}$/;
export const guidesEnabled = (courseId: string) => COURSE_ID_RE.test(courseId) && !ARCHIVED_COURSES[courseId];
const MAX_CONTENT_BYTES = 4 * 1024 * 1024;

const guidesTable   = () => getTableClient('LabGuides');
const progressTable = () => getTableClient('LabGuideProgress');
const container = () => BlobServiceClient.fromConnectionString(process.env.STORAGE_CONNECTION_STRING!).getContainerClient('lab-guides');
const ppk = (courseId: string, guideId: string) => `${courseId}:${guideId}`;
const bad = (status: number, error: string): HttpResponseInit => ({ status, jsonBody: { error } });
const SAFE_ID = /^[a-zA-Z0-9-]{1,64}$/;

let ready = false;
async function ensureGuideStorage() {
  await ensureTables();
  if (ready) return;
  for (const t of ['LabGuides', 'LabGuideProgress']) {
    try { await getTableClient(t).createTable(); } catch (e: any) { if (e?.statusCode !== 409) throw e; }
  }
  await container().createIfNotExists();
  ready = true;
}

async function instructor(req: HttpRequest) { const u = await getSessionUser(req); return u?.role === 'instructor' ? u : null; }
async function canRead(req: HttpRequest, courseId: string) {
  const u = await getSessionUser(req);
  if (!u) return null;
  if (u.role === 'instructor') return u;
  try { await studentCoursesTable().getEntity(u.email, courseId); return u; } catch { return null; }
}
const parseJson = <T>(s: unknown, fallback: T): T => { try { return JSON.parse(String(s ?? '')) as T; } catch { return fallback; } };

async function readContent(blobName: string): Promise<any> {
  const buf = await container().getBlockBlobClient(blobName).downloadToBuffer();
  return JSON.parse(buf.toString('utf8'));
}

// ── Instructor: list ────────────────────────────────────────────────────────
app.http('instructor-lab-guides', {
  methods: ['GET'], authLevel: 'anonymous', route: 'instructor/lab-guides',
  handler: async (req) => {
    try {
      await ensureGuideStorage();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const courseId = req.query.get('courseId') ?? '';
      if (!guidesEnabled(courseId)) return { status: 200, jsonBody: { enabled: false, guides: [] } };
      const guides: any[] = [];
      for await (const g of guidesTable().listEntities<any>({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
        guides.push({
          guideId: g.rowKey, title: g.title ?? '', subtitle: g.subtitle ?? '', published: g.published === 'true',
          moduleCount: Number(g.moduleCount ?? 0), modules: parseJson(g.modulesJson, []), createdAt: g.createdAt ?? '', updatedAt: g.updatedAt ?? '',
          hasInstructorVersion: !!g.instructorBlobName, instructorUpdatedAt: g.instructorUpdatedAt ?? '', instructorModuleCount: Number(g.instructorModuleCount ?? 0),
        });
      }
      guides.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return { status: 200, jsonBody: { enabled: true, guides } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor: create / replace ────────────────────────────────────────────
app.http('instructor-lab-guides-save', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/lab-guides/save',
  handler: async (req) => {
    try {
      await ensureGuideStorage();
      const user = await instructor(req);
      if (!user) return bad(403, 'Forbidden');
      const b = await req.json().catch(() => ({})) as any;
      const courseId = String(b.courseId ?? '');
      if (!guidesEnabled(courseId)) return bad(400, 'Lab guides are not enabled for this course.');
      const sections = Array.isArray(b.content?.sections) ? b.content.sections : [];
      if (sections.length === 0) return bad(400, 'The guide has no sections.');
      const guideId = b.guideId && SAFE_ID.test(b.guideId) ? String(b.guideId) : randomUUID();
      const content = JSON.stringify({ css: String(b.content?.css ?? ''), sections });
      if (Buffer.byteLength(content) > MAX_CONTENT_BYTES) return bad(400, 'Guide is too large (max 4 MB).');

      const blobName = `${courseId}/${guideId}.json`;
      await container().getBlockBlobClient(blobName).upload(content, Buffer.byteLength(content), {
        blobHTTPHeaders: { blobContentType: 'application/json' },
      });
      const modules = sections.map((s: any) => ({ id: String(s.id), label: String(s.label ?? ''), group: String(s.group ?? ''), num: String(s.num ?? '') }));
      const now = new Date().toISOString();
      let createdAt = now;
      let keepInstructor: any = {};
      try {
        const prev = await guidesTable().getEntity<any>(courseId, guideId);
        createdAt = prev.createdAt ?? now;
        if (prev.instructorBlobName) keepInstructor = { instructorBlobName: prev.instructorBlobName, instructorUpdatedAt: prev.instructorUpdatedAt ?? '', instructorModuleCount: prev.instructorModuleCount ?? 0 };
      } catch { /* new */ }
      await guidesTable().upsertEntity({
        partitionKey: courseId, rowKey: guideId,
        title: String(b.title ?? 'Lab Guide').slice(0, 200), subtitle: String(b.subtitle ?? '').slice(0, 300),
        published: String(b.published === true), moduleCount: modules.length, modulesJson: JSON.stringify(modules),
        blobName, createdAt, updatedAt: now, createdBy: user.email,
        ...keepInstructor,
      }, 'Replace');
      return { status: 200, jsonBody: { ok: true, guideId } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor: rename / publish ────────────────────────────────────────────
app.http('instructor-lab-guides-update', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/lab-guides/update',
  handler: async (req) => {
    try {
      await ensureGuideStorage();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const b = await req.json().catch(() => ({})) as any;
      const courseId = String(b.courseId ?? ''), guideId = String(b.guideId ?? '');
      if (!guidesEnabled(courseId) || !SAFE_ID.test(guideId)) return bad(400, 'Invalid request');
      const patch: any = { partitionKey: courseId, rowKey: guideId, updatedAt: new Date().toISOString() };
      if (typeof b.title === 'string') patch.title = b.title.slice(0, 200);
      if (typeof b.subtitle === 'string') patch.subtitle = b.subtitle.slice(0, 300);
      if (typeof b.published === 'boolean') patch.published = String(b.published);
      await guidesTable().updateEntity(patch, 'Merge');
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor: delete ──────────────────────────────────────────────────────
app.http('instructor-lab-guides-delete', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/lab-guides/delete',
  handler: async (req) => {
    try {
      await ensureGuideStorage();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const { courseId = '', guideId = '' } = await req.json().catch(() => ({})) as any;
      if (!guidesEnabled(courseId) || !SAFE_ID.test(guideId)) return bad(400, 'Invalid request');
      try {
        const g = await guidesTable().getEntity<any>(courseId, guideId);
        if (g.blobName) await container().getBlockBlobClient(g.blobName).deleteIfExists();
        if (g.instructorBlobName) await container().getBlockBlobClient(g.instructorBlobName).deleteIfExists();
      } catch { /* already gone */ }
      const rows: string[] = [];
      for await (const p of progressTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${ppk(courseId, guideId)}'` } })) rows.push(p.rowKey as string);
      for (const rk of rows) await progressTable().deleteEntity(ppk(courseId, guideId), rk).catch(() => {});
      await guidesTable().deleteEntity(courseId, guideId).catch(() => {});
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor: progress per student ────────────────────────────────────────
app.http('instructor-lab-guides-progress', {
  methods: ['GET'], authLevel: 'anonymous', route: 'instructor/lab-guides/progress',
  handler: async (req) => {
    try {
      await ensureGuideStorage();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const courseId = req.query.get('courseId') ?? '', guideId = req.query.get('guideId') ?? '';
      if (!guidesEnabled(courseId) || !SAFE_ID.test(guideId)) return bad(400, 'Invalid request');
      const done: Record<string, { completed: string[]; updatedAt: string }> = {};
      for await (const p of progressTable().listEntities<any>({ queryOptions: { filter: `PartitionKey eq '${ppk(courseId, guideId)}'` } })) {
        done[p.rowKey as string] = { completed: parseJson(p.completedJson, []), updatedAt: p.updatedAt ?? '' };
      }
      const students: any[] = [];
      for await (const sc of studentCoursesTable().listEntities({ queryOptions: { filter: `RowKey eq '${courseId}'` } })) {
        if ((sc as any).status === 'dropped') continue; // dropped students are excluded from progress
        const email = sc.partitionKey as string;
        let firstName = email, lastName = '', role = 'student';
        try { const u = await usersTable().getEntity<any>('users', email); firstName = u.firstName ?? email; lastName = u.lastName ?? ''; role = u.role ?? 'student'; } catch { /* keep */ }
        if (role === 'instructor') continue;
        students.push({ email, firstName, lastName, completed: done[email]?.completed ?? [], updatedAt: done[email]?.updatedAt ?? '' });
      }
      students.sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`));
      return { status: 200, jsonBody: { students } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor version: upload / replace ─────────────────────────────────────
app.http('instructor-lab-guides-save-instructor', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/lab-guides/save-instructor',
  handler: async (req) => {
    try {
      await ensureGuideStorage();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const b = await req.json().catch(() => ({})) as any;
      const courseId = String(b.courseId ?? ''), guideId = String(b.guideId ?? '');
      if (!guidesEnabled(courseId) || !SAFE_ID.test(guideId)) return bad(400, 'Invalid request');
      try { await guidesTable().getEntity(courseId, guideId); } catch { return bad(404, 'Guide not found'); }
      const sections = Array.isArray(b.content?.sections) ? b.content.sections : [];
      if (sections.length === 0) return bad(400, 'The instructor guide has no sections.');
      const content = JSON.stringify({ css: String(b.content?.css ?? ''), sections });
      if (Buffer.byteLength(content) > MAX_CONTENT_BYTES) return bad(400, 'Guide is too large (max 4 MB).');
      const instructorBlobName = `${courseId}/${guideId}.instructor.json`;
      await container().getBlockBlobClient(instructorBlobName).upload(content, Buffer.byteLength(content), { blobHTTPHeaders: { blobContentType: 'application/json' } });
      await guidesTable().updateEntity({
        partitionKey: courseId, rowKey: guideId, instructorBlobName,
        instructorUpdatedAt: new Date().toISOString(), instructorModuleCount: sections.length,
      }, 'Merge');
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor version: remove ───────────────────────────────────────────────
app.http('instructor-lab-guides-delete-instructor', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/lab-guides/delete-instructor',
  handler: async (req) => {
    try {
      await ensureGuideStorage();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const { courseId = '', guideId = '' } = await req.json().catch(() => ({})) as any;
      if (!guidesEnabled(courseId) || !SAFE_ID.test(guideId)) return bad(400, 'Invalid request');
      let g: any;
      try { g = await guidesTable().getEntity<any>(courseId, guideId); } catch { return bad(404, 'Guide not found'); }
      if (g.instructorBlobName) await container().getBlockBlobClient(g.instructorBlobName).deleteIfExists().catch(() => {});
      await guidesTable().updateEntity({ partitionKey: courseId, rowKey: guideId, instructorBlobName: '', instructorUpdatedAt: '', instructorModuleCount: 0 }, 'Merge');
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Instructor version: content (INSTRUCTORS ONLY) ───────────────────────────
app.http('instructor-lab-guides-instructor-content', {
  methods: ['GET'], authLevel: 'anonymous', route: 'instructor/lab-guides/instructor-content',
  handler: async (req) => {
    try {
      await ensureGuideStorage();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const courseId = req.query.get('courseId') ?? '', guideId = req.query.get('guideId') ?? '';
      if (!guidesEnabled(courseId) || !SAFE_ID.test(guideId)) return bad(404, 'Not found');
      let g: any;
      try { g = await guidesTable().getEntity<any>(courseId, guideId); } catch { return bad(404, 'Guide not found'); }
      if (!g.instructorBlobName) return bad(404, 'No instructor version has been uploaded for this guide.');
      const content = await readContent(g.instructorBlobName);
      return {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
        jsonBody: { guideId, title: g.title ?? '', subtitle: g.subtitle ?? '', css: content.css ?? '', sections: content.sections ?? [], completed: [], instructorVersion: true },
      };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Student: list published guides + my progress ────────────────────────────
app.http('student-lab-guides', {
  methods: ['GET'], authLevel: 'anonymous', route: 'student/lab-guides',
  handler: async (req) => {
    try {
      await ensureGuideStorage();
      const courseId = req.query.get('courseId') ?? '';
      if (!guidesEnabled(courseId)) return { status: 200, jsonBody: { enabled: false, guides: [] } };
      const user = await canRead(req, courseId);
      if (!user) return { status: 200, jsonBody: { enabled: false, guides: [] } };
      const guides: any[] = [];
      for await (const g of guidesTable().listEntities<any>({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
        if (g.published !== 'true' && user.role !== 'instructor') continue;
        let completed: string[] = [];
        try { completed = parseJson((await progressTable().getEntity<any>(ppk(courseId, g.rowKey as string), user.email)).completedJson, []); } catch { /* none */ }
        guides.push({
          guideId: g.rowKey, title: g.title ?? '', subtitle: g.subtitle ?? '', moduleCount: Number(g.moduleCount ?? 0),
          modules: parseJson(g.modulesJson, []), completedCount: completed.length, published: g.published === 'true', createdAt: g.createdAt ?? '',
        });
      }
      guides.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return { status: 200, jsonBody: { enabled: true, guides } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Student: guide content + my progress ────────────────────────────────────
app.http('student-lab-guides-content', {
  methods: ['GET'], authLevel: 'anonymous', route: 'student/lab-guides/content',
  handler: async (req) => {
    try {
      await ensureGuideStorage();
      const courseId = req.query.get('courseId') ?? '', guideId = req.query.get('guideId') ?? '';
      if (!guidesEnabled(courseId) || !SAFE_ID.test(guideId)) return bad(404, 'Not found');
      const user = await canRead(req, courseId);
      if (!user) return bad(403, 'Not enrolled in this course');
      let g: any;
      try { g = await guidesTable().getEntity<any>(courseId, guideId); } catch { return bad(404, 'Guide not found'); }
      if (g.published !== 'true' && user.role !== 'instructor') return bad(404, 'Guide not found');
      const content = await readContent(g.blobName);
      let completed: string[] = [];
      try { completed = parseJson((await progressTable().getEntity<any>(ppk(courseId, guideId), user.email)).completedJson, []); } catch { /* none */ }
      return {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
        jsonBody: { guideId, title: g.title ?? '', subtitle: g.subtitle ?? '', css: content.css ?? '', sections: content.sections ?? [], completed },
      };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

// ── Student: mark a section complete / incomplete ───────────────────────────
app.http('student-lab-guides-progress', {
  methods: ['POST'], authLevel: 'anonymous', route: 'student/lab-guides/progress',
  handler: async (req) => {
    try {
      await ensureGuideStorage();
      const { courseId = '', guideId = '', sectionId = '', done } = await req.json().catch(() => ({})) as any;
      if (!guidesEnabled(courseId) || !SAFE_ID.test(guideId) || typeof sectionId !== 'string' || !sectionId || sectionId.length > 80) return bad(400, 'Invalid request');
      const user = await canRead(req, courseId);
      if (!user) return bad(403, 'Not enrolled in this course');
      let g: any;
      try { g = await guidesTable().getEntity<any>(courseId, guideId); } catch { return bad(404, 'Guide not found'); }
      const validIds = new Set(parseJson<any[]>(g.modulesJson, []).map(m => m.id));
      if (!validIds.has(sectionId)) return bad(400, 'Unknown section');
      let completed: string[] = [];
      try { completed = parseJson((await progressTable().getEntity<any>(ppk(courseId, guideId), user.email)).completedJson, []); } catch { /* none */ }
      const set = new Set(completed.filter(id => validIds.has(id)));
      if (done) set.add(sectionId); else set.delete(sectionId);
      const next = [...set];
      await progressTable().upsertEntity({ partitionKey: ppk(courseId, guideId), rowKey: user.email, completedJson: JSON.stringify(next), updatedAt: new Date().toISOString() }, 'Replace');
      return { status: 200, jsonBody: { ok: true, completed: next } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});
