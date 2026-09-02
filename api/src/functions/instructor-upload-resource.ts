import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { BlobServiceClient, BlobSASPermissions } from '@azure/storage-blob';
import { resourcesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

const CONTAINER = 'resources';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') {
      return { status: 403, jsonBody: { error: 'Forbidden' } };
    }

    // Parse multipart form data
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch (e: any) {
      return { status: 400, jsonBody: { error: `formData parse error: ${e?.message}` } };
    }

    const file      = formData.get('file') as File | null;
    const courseId  = (formData.get('courseId') as string | null) ?? '';
    const title     = (formData.get('title') as string | null) ?? '';
    const description = (formData.get('description') as string | null) ?? '';
    const category  = (formData.get('category') as string | null) ?? 'General';
    const published = (formData.get('published') as string | null) === 'true';

    if (!file || !courseId) {
      return { status: 400, jsonBody: { error: 'file and courseId are required' } };
    }

    const connStr = process.env.STORAGE_CONNECTION_STRING!;
    const safeName = file.name.replace(/[^a-zA-Z0-9._\-]/g, '_');
    const blobName = `${courseId}/${crypto.randomUUID()}-${safeName}`;

    // Upload file buffer to Azure Blob Storage
    const blobServiceClient = BlobServiceClient.fromConnectionString(connStr);
    const containerClient   = blobServiceClient.getContainerClient(CONTAINER);
    const blockBlobClient   = containerClient.getBlockBlobClient(blobName);

    const arrayBuffer = await file.arrayBuffer();
    const buffer      = Buffer.from(arrayBuffer);

    await blockBlobClient.uploadData(buffer, {
      blobHTTPHeaders: {
        blobContentType: file.type || 'application/octet-stream',
        blobContentDisposition: `attachment; filename="${file.name}"`,
      },
    });

    // Generate a 2-year download SAS URL (stored with the resource record)
    const downloadUrl = await blockBlobClient.generateSasUrl({
      permissions: BlobSASPermissions.parse('r'),
      expiresOn:   new Date(Date.now() + 2 * 365 * 24 * 60 * 60 * 1000),
    });

    // Save resource metadata to Table Storage
    const resourceId = crypto.randomUUID();
    await resourcesTable().upsertEntity({
      partitionKey: courseId,
      rowKey:       resourceId,
      title:        title || file.name,
      description:  description,
      type:         'file',
      url:          downloadUrl,
      content:      null,
      category:     category,
      published:    published,
      blobName:     blobName,
      fileName:     file.name,
      fileSize:     file.size,
      createdAt:    new Date().toISOString(),
    }, 'Replace');

    return { status: 200, jsonBody: { resourceId, blobName, downloadUrl } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message ?? 'Unknown error' } };
  }
}

app.http('instructor-upload-resource', {
  methods: ['POST'], authLevel: 'anonymous',
  route: 'instructor/upload-resource', handler,
});
