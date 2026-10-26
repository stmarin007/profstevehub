/**
 * Final Project files (ADDITIVE) — e.g. the CYBR 4310 evidence handover ZIP.
 *
 * Files live in the PRIVATE blob container "final-project-files" and are never public.
 * Metadata is kept on the course's FinalProjectConfigs entity (attachmentsJson) so it
 * survives template re-imports. Large files are uploaded in chunks (stageBlock/commit)
 * to stay well under request-size limits.
 *
 *   GET  /api/instructor/final-project/files?courseId=
 *   POST /api/instructor/final-project/files/chunk   { courseId, uploadId, index, data(base64) }
 *   POST /api/instructor/final-project/files/commit  { courseId, uploadId, totalChunks, fileName, contentType, size, label, description }
 *   POST /api/instructor/final-project/files/delete  { courseId, fileId }
 *   GET  /api/student/final-project/file?courseId=&fileId=   → 302 to a 1-hour read-only link (enrolled students + instructors)
 */
import { app, HttpRequest, HttpResponseInit } from '@azure/functions';
import { BlobServiceClient, BlobSASPermissions } from '@azure/storage-blob';
import { ensureTables, finalProjectConfigsTable, studentCoursesTable } from '../lib/db';
import { getSessionUser } from '../lib/auth';

const CONTAINER = 'final-project-files';
const container = () => BlobServiceClient.fromConnectionString(process.env.STORAGE_CONNECTION_STRING!).getContainerClient(CONTAINER);
const bad = (status: number, error: string): HttpResponseInit => ({ status, jsonBody: { error } });
const UUID_RE = /^[0-9a-f-]{36}$/i;
const blockId = (uploadId: string, index: number) => Buffer.from(`${uploadId}-${String(index).padStart(6, '0')}`).toString('base64');

interface Attachment { fileId: string; label: string; fileName: string; contentType: string; size: number; description: string; blobName: string; uploadedAt: string; }

async function activeConfig(courseId: string): Promise<any | null> {
  for await (const c of finalProjectConfigsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
    if ((c as any).active === 'true') return c;
  }
  return null;
}
const readAttachments = (cfg: any): Attachment[] => { try { return JSON.parse(cfg?.attachmentsJson ?? '[]'); } catch { return []; } };
async function writeAttachments(cfg: any, list: Attachment[]) {
  await finalProjectConfigsTable().updateEntity({ partitionKey: cfg.partitionKey, rowKey: cfg.rowKey, attachmentsJson: JSON.stringify(list) }, 'Merge');
}
async function instructor(req: HttpRequest) { const u = await getSessionUser(req); return u?.role === 'instructor' ? u : null; }

app.http('instructor-final-project-files', {
  methods: ['GET'], authLevel: 'anonymous', route: 'instructor/final-project/files',
  handler: async (req) => {
    try {
      await ensureTables();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const cfg = await activeConfig(req.query.get('courseId') ?? '');
      if (!cfg) return { status: 200, jsonBody: { files: [], configured: false } };
      return { status: 200, jsonBody: { configured: true, files: readAttachments(cfg).map(({ blobName: _b, ...rest }) => rest) } };
    } catch (e: any) { return bad(500, e?.message ?? 'Server error'); }
  },
});

app.http('instructor-final-project-files-chunk', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/final-project/files/chunk',
  handler: async (req) => {
    try {
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const { courseId = '', uploadId = '', index, data = '' } = await req.json().catch(() => ({})) as any;
      if (!courseId || !UUID_RE.test(uploadId) || !Number.isInteger(index) || index < 0 || !data) return bad(400, 'Invalid chunk');
      const buf = Buffer.from(data, 'base64');
      await container().createIfNotExists();
      await container().getBlockBlobClient(`${courseId}/${uploadId}`).stageBlock(blockId(uploadId, index), buf, buf.length);
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Upload failed'); }
  },
});

app.http('instructor-final-project-files-commit', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/final-project/files/commit',
  handler: async (req) => {
    try {
      await ensureTables();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const b = await req.json().catch(() => ({})) as any;
      const courseId = String(b.courseId ?? ''), uploadId = String(b.uploadId ?? '');
      const totalChunks = Number(b.totalChunks);
      if (!courseId || !UUID_RE.test(uploadId) || !(totalChunks >= 1)) return bad(400, 'Invalid commit');
      const cfg = await activeConfig(courseId);
      if (!cfg) return bad(400, 'Import the Final Project for this course first.');

      const fileName = String(b.fileName ?? 'file').replace(/[\r\n"]/g, '_').slice(0, 200);
      const contentType = String(b.contentType || 'application/octet-stream');
      const blobName = `${courseId}/${uploadId}`;
      await container().getBlockBlobClient(blobName).commitBlockList(
        Array.from({ length: totalChunks }, (_, i) => blockId(uploadId, i)),
        { blobHTTPHeaders: { blobContentType: contentType, blobContentDisposition: `attachment; filename="${fileName}"` } },
      );

      const list = readAttachments(cfg);
      list.push({
        fileId: uploadId, blobName, fileName, contentType,
        size: Number(b.size) || 0,
        label: String(b.label || fileName).slice(0, 120),
        description: String(b.description ?? '').slice(0, 500),
        uploadedAt: new Date().toISOString(),
      });
      await writeAttachments(cfg, list);
      return { status: 200, jsonBody: { ok: true, fileId: uploadId } };
    } catch (e: any) { return bad(500, e?.message ?? 'Commit failed'); }
  },
});

app.http('instructor-final-project-files-delete', {
  methods: ['POST'], authLevel: 'anonymous', route: 'instructor/final-project/files/delete',
  handler: async (req) => {
    try {
      await ensureTables();
      if (!await instructor(req)) return bad(403, 'Forbidden');
      const { courseId = '', fileId = '' } = await req.json().catch(() => ({})) as any;
      const cfg = await activeConfig(courseId);
      if (!cfg) return bad(404, 'Not found');
      const list = readAttachments(cfg);
      const f = list.find(a => a.fileId === fileId);
      if (!f) return bad(404, 'File not found');
      await container().getBlockBlobClient(f.blobName).deleteIfExists().catch(() => {});
      await writeAttachments(cfg, list.filter(a => a.fileId !== fileId));
      return { status: 200, jsonBody: { ok: true } };
    } catch (e: any) { return bad(500, e?.message ?? 'Delete failed'); }
  },
});

app.http('student-final-project-file', {
  methods: ['GET'], authLevel: 'anonymous', route: 'student/final-project/file',
  handler: async (req) => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user) return bad(401, 'Not authenticated');
      const courseId = req.query.get('courseId') ?? '';
      const fileId = req.query.get('fileId') ?? '';
      if (user.role !== 'instructor') {
        try { await studentCoursesTable().getEntity(user.email, courseId); } catch { return bad(403, 'Not enrolled in this course'); }
      }
      const cfg = await activeConfig(courseId);
      const f = cfg ? readAttachments(cfg).find(a => a.fileId === fileId) : undefined;
      if (!f) return bad(404, 'File not found');
      const url = await container().getBlockBlobClient(f.blobName).generateSasUrl({
        permissions: BlobSASPermissions.parse('r'),
        expiresOn: new Date(Date.now() + 60 * 60 * 1000),
        contentDisposition: `attachment; filename="${f.fileName}"`,
      });
      return { status: 302, headers: { Location: url, 'Cache-Control': 'no-store' } };
    } catch (e: any) { return bad(500, e?.message ?? 'Download failed'); }
  },
});
