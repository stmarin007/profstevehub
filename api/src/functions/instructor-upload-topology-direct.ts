import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { BlobServiceClient } from '@azure/storage-blob';
import { getSessionUser } from '../lib/auth';
import { v4 as uuidv4 } from 'uuid';

const CONN_STR = process.env.STORAGE_CONNECTION_STRING!;

/**
 * POST /api/instructor/upload-topology-direct
 *
 * Accepts a topology image as base64 JSON and uploads it server-side.
 * Does NOT use generateSasUrl — works with any connection string format.
 * Body: { filename: string, contentType: string, data: string (base64) }
 * Returns: { url: string }
 */
async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const body = await req.json() as any;
    const { filename, contentType, data } = body;
    if (!filename || !data) return { status: 400, jsonBody: { error: 'filename and data required' } };

    const safeName = filename.replace(/[^a-zA-Z0-9._\-]/g, '_');
    const blobName = `${uuidv4()}-${safeName}`;

    const blobServiceClient = BlobServiceClient.fromConnectionString(CONN_STR);
    const containerClient = blobServiceClient.getContainerClient('pod-topology');
    await containerClient.createIfNotExists(); // private container — no public access needed

    const blockBlobClient = containerClient.getBlockBlobClient(blobName);
    const buffer = Buffer.from(data, 'base64');
    await blockBlobClient.uploadData(buffer, {
      blobHTTPHeaders: { blobContentType: contentType || 'image/png' },
    });

    // Generate a long-lived read SAS URL (5 years)
    const { BlobSASPermissions } = await import('@azure/storage-blob');
    const url = await blockBlobClient.generateSasUrl({
      permissions: BlobSASPermissions.parse('r'),
      expiresOn: new Date(Date.now() + 5 * 365 * 24 * 60 * 60 * 1000),
    });

    return { status: 200, jsonBody: { url } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message ?? 'Upload failed' } };
  }
}

app.http('instructor-upload-topology-direct', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/upload-topology-direct',
  handler,
});
