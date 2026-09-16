import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { BlobServiceClient, BlobSASPermissions } from '@azure/storage-blob';
import { getSessionUser } from '../lib/auth';

const CONN_STR = process.env.STORAGE_CONNECTION_STRING!;

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const body = await req.json() as any;
    const { courseId, fileName, mimeType, container: containerParam } = body;

    // Support multiple upload targets: 'resources' (default), 'quiz-images', 'pod-topology'
    const isQuizImages  = containerParam === 'quiz-images';
    const isPodTopology = containerParam === 'pod-topology';

    if (!fileName) return { status: 400, jsonBody: { error: 'fileName required' } };
    if (!isQuizImages && !isPodTopology && !courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

    const safeName = fileName.replace(/[^a-zA-Z0-9._\-]/g, '_');
    const CONTAINER = 'resources';
    const blobName = isQuizImages
      ? `quiz-images/${crypto.randomUUID()}-${safeName}`
      : isPodTopology
        ? `pod-topology/${crypto.randomUUID()}-${safeName}`
        : `${courseId}/${crypto.randomUUID()}-${safeName}`;

    const blobServiceClient = BlobServiceClient.fromConnectionString(CONN_STR);
    const containerClient   = blobServiceClient.getContainerClient(CONTAINER);
    const blockBlobClient   = containerClient.getBlockBlobClient(blobName);

    // Upload SAS — write permission, valid 2 hours
    const uploadUrl = await blockBlobClient.generateSasUrl({
      permissions: BlobSASPermissions.parse('cw'),
      expiresOn:   new Date(Date.now() + 2 * 60 * 60 * 1000),
      contentType: mimeType || 'application/octet-stream',
    });

    // Download SAS — read only, valid 10 years (permanent for class use)
    const downloadUrl = await blockBlobClient.generateSasUrl({
      permissions: BlobSASPermissions.parse('r'),
      expiresOn:   new Date(Date.now() + 10 * 365 * 24 * 60 * 60 * 1000),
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
