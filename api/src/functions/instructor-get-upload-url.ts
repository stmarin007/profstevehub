import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { BlobServiceClient, BlobSASPermissions } from '@azure/storage-blob';
import { getSessionUser } from '../lib/auth';

const CONTAINER = 'resources';
const CONN_STR  = process.env.AZURE_STORAGE_CONNECTION_STRING!;

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const { courseId, fileName, mimeType } = await req.json() as any;
    if (!courseId || !fileName) return { status: 400, jsonBody: { error: 'courseId and fileName required' } };

    // Unique path: courseId/uuid-sanitized-name  (avoids collisions, groups by course)
    const safeName = fileName.replace(/[^a-zA-Z0-9._\-]/g, '_');
    const blobName = `${courseId}/${crypto.randomUUID()}-${safeName}`;

    const blobServiceClient = BlobServiceClient.fromConnectionString(CONN_STR);
    const containerClient   = blobServiceClient.getContainerClient(CONTAINER);
    const blockBlobClient   = containerClient.getBlockBlobClient(blobName);

    // Upload SAS — write permission, valid 2 hours (browser upload window)
    const uploadUrl = await blockBlobClient.generateSasUrl({
      permissions: BlobSASPermissions.parse('cw'),
      expiresOn:   new Date(Date.now() + 2 * 60 * 60 * 1000),
      contentType: mimeType || 'application/octet-stream',
    });

    // Download SAS — read only, valid 2 years (effectively permanent for class use)
    const downloadUrl = await blockBlobClient.generateSasUrl({
      permissions: BlobSASPermissions.parse('r'),
      expiresOn:   new Date(Date.now() + 2 * 365 * 24 * 60 * 60 * 1000),
    });

    return { status: 200, jsonBody: { uploadUrl, downloadUrl, blobName } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message ?? 'Unknown error' } };
  }
}

app.http('instructor-get-upload-url', {
  methods: ['POST'], authLevel: 'anonymous',
  route: 'instructor/get-upload-url', handler,
});
