import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { quizImagesContainer, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { v4 as uuidv4 } from 'uuid';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const body = await req.json() as { filename?: string; contentType?: string; data?: string };
    if (!body.filename || !body.contentType || !body.data) {
      return { status: 400, jsonBody: { error: 'filename, contentType, and data (base64) required' } };
    }

    const container = quizImagesContainer();
    await container.createIfNotExists({ access: 'blob' });

    const ext = body.filename.split('.').pop() ?? 'bin';
    const blobName = `${uuidv4()}.${ext}`;
    const buffer = Buffer.from(body.data, 'base64');

    const blockBlob = container.getBlockBlobClient(blobName);
    await blockBlob.upload(buffer, buffer.length, {
      blobHTTPHeaders: { blobContentType: body.contentType },
    });

    return { status: 200, jsonBody: { url: blockBlob.url } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-upload-image', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/upload-image', handler });
