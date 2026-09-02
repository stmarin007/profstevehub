import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { BlobServiceClient } from '@azure/storage-blob';
import { resourcesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

const CONTAINER = 'resources';
const CONN_STR  = process.env.AZURE_STORAGE_CONNECTION_STRING!;

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };
    const body = await req.json() as any;

    // Fetch the entity first so we can delete the blob if one exists
    try {
      const entity = await resourcesTable().getEntity<any>(body.courseId, body.resourceId);
      if (entity?.blobName) {
        const blobClient = BlobServiceClient.fromConnectionString(CONN_STR)
          .getContainerClient(CONTAINER)
          .getBlockBlobClient(entity.blobName);
        await blobClient.deleteIfExists();
      }
    } catch { /* entity may not exist — still proceed */ }

    await resourcesTable().deleteEntity(body.courseId, body.resourceId);
    return { status: 200, jsonBody: { success: true } };
  } catch (e: any) { return { status: 500, jsonBody: { error: e?.message } }; }
}
app.http('instructor-delete-resource', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/delete-resource', handler });
