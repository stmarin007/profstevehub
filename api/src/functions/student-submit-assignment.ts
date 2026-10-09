import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { assignmentSubmissionsTable, assignmentsTable, assignmentFilesContainer } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { isAfter } from '../lib/time';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    const user = await getSessionUser(req);
    if (!user) return { status: 401, jsonBody: { error: 'Not authenticated' } };

    const body = await req.json() as any;
    const { assignmentId, courseId, textContent, fileBase64, fileName, mimeType } = body;
    if (!assignmentId || !courseId) return { status: 400, jsonBody: { error: 'assignmentId and courseId required' } };

    // Verify assignment exists and is published
    let assignment: any;
    try {
      assignment = await assignmentsTable().getEntity<any>(courseId, assignmentId);
    } catch {
      return { status: 404, jsonBody: { error: 'Assignment not found' } };
    }
    if (!assignment.published) return { status: 403, jsonBody: { error: 'Assignment not published' } };

    // Check if already submitted — no resubmissions once graded
    try {
      const existing = await assignmentSubmissionsTable().getEntity<any>(assignmentId, user.email);
      if ((existing as any).status === 'graded') {
        return { status: 409, jsonBody: { error: 'Assignment already graded — cannot resubmit' } };
      }
    } catch { /* no existing submission, proceed */ }

    let fileUrl: string | null = null;
    let storedFileName: string | null = null;

    // Handle file upload
    if (fileBase64 && fileName) {
      try {
        const container = assignmentFilesContainer();
        await container.createIfNotExists({ access: 'blob' });
        const ext = fileName.split('.').pop() ?? 'bin';
        const blobName = `${assignmentId}/${user.email}-${Date.now()}.${ext}`;
        const buffer = Buffer.from(fileBase64, 'base64');
        const blockBlob = container.getBlockBlobClient(blobName);
        await blockBlob.upload(buffer, buffer.length, { blobHTTPHeaders: { blobContentType: mimeType ?? 'application/octet-stream' } });
        fileUrl = blockBlob.url;
        storedFileName = fileName;
      } catch (uploadErr: any) {
        console.error('File upload failed:', uploadErr);
        return { status: 500, jsonBody: { error: 'File upload failed: ' + uploadErr?.message } };
      }
    }

    const dueDate = assignment.dueDate ?? '';
    const submittedAt = new Date().toISOString();
    const isLate = dueDate ? isAfter(submittedAt, dueDate) : false;

    await assignmentSubmissionsTable().upsertEntity({
      partitionKey: assignmentId,
      rowKey: user.email,
      courseId,
      categoryId: assignment.categoryId,
      textContent: textContent ?? null,
      fileUrl,
      fileName: storedFileName,
      submittedAt,
      dueDate,
      points: null,
      maxPoints: assignment.maxPoints ?? 0,
      feedback: '',
      status: isLate ? 'late' : 'submitted',
    }, 'Replace');

    return { status: 200, jsonBody: { ok: true, isLate } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('student-submit-assignment', { methods: ['POST'], authLevel: 'anonymous', route: 'student/submit-assignment', handler });
