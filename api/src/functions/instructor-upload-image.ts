import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { BlobServiceClient, BlobSASPermissions } from '@azure/storage-blob';
import { getSessionUser } from '../lib/auth';
import { v4 as uuidv4 } from 'uuid';

const CONN_STR = process.env.STORAGE_CONNECTION_STRING!;

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const body = await req.json() as { filename?: string; contentType?: string; data?: string };
    if (!body.filename || !body.contentType || !body.data) {
      return { status: 400, jsonBody: { error: 'filename, contentType, and data (base64) required' } };
    }

    const blobService = BlobServiceClient.fromConnectionString(CONN_STR);
    const container = blobService.getContainerClient('quiz-images');

    // Ensure container exists with blob-level public access
    try {
      await container.createIfNotExists({ access: 'blob' });
    } catch { /* already exists */ }

    const ext = body.filename.split('.').pop()?.toLowerCase() ?? 'bin';
    const blobName = `${uuidv4()}.${ext}`;
    const buffer = Buffer.from(body.data, 'base64');

    const blockBlob = container.getBlockBlobClient(blobName);
    await blockBlob.upload(buffer, buffer.length, {
      blobHTTPHeaders: { blobContentType: body.contentType },
    });

    // Generate a long-lived read SAS URL (10 years) so images always load
    // regardless of container public access settings
    const url = await blockBlob.generateSasUrl({
      permissions: BlobSASPermissions.parse('r'),
      startsOn: new Date(Date.now() - 60 * 1000),
      expiresOn: new Date(Date.now() + 10 * 365 * 24 * 60 * 60 * 1000),
    });

    return { status: 200, jsonBody: { url } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message ?? 'Unknown error' } };
  }
}

app.http('instructor-upload-image', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/upload-image', handler });
