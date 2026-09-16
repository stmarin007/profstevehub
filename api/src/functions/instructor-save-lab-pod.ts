import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { labPodsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { v4 as uuidv4 } from 'uuid';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const body = await req.json() as {
      courseId?: string; podId?: string; podName?: string; rdpHost?: string;
      devices?: any[]; topologyImageUrl?: string; notes?: string;
    };

    const { courseId, podName, rdpHost } = body;
    if (!courseId || !podName) return { status: 400, jsonBody: { error: 'courseId and podName required' } };

    const podId = body.podId || uuidv4();
    const isNew = !body.podId;

    await labPodsTable().upsertEntity({
      partitionKey: courseId,
      rowKey: podId,
      podName,
      rdpHost: rdpHost ?? '',
      devicesJson: JSON.stringify(body.devices ?? []),
      topologyImageUrl: body.topologyImageUrl ?? '',
      notes: body.notes ?? '',
      ...(isNew ? { createdAt: new Date().toISOString() } : {}),
    }, isNew ? 'Replace' : 'Merge');

    return { status: 200, jsonBody: { podId } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-save-lab-pod', { methods: ['POST'], authLevel: 'anonymous', route: 'instructor/save-lab-pod', handler });
