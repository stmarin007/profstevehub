import { app, HttpRequest, HttpResponseInit } from '@azure/functions';
import { ensureTables, labAssignmentsV2Table } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { ensureCloudTables, cloudInstancesTable, getCloudAccess, isIpv4OrEmpty } from '../lib/labCloud';

/**
 * POST /api/student/lab-cloud-instance  { courseId, publicIp, privateIp }
 * A pod member records the public/private IP of the EC2 instance they created.
 * Only for pods that have cloud access configured. Shared by the whole pod.
 */
app.http('student-lab-cloud-instance', {
  methods: ['POST'], authLevel: 'anonymous', route: 'student/lab-cloud-instance',
  handler: async (req: HttpRequest): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      await ensureCloudTables();
      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Not authenticated' } };
      const { courseId = '', publicIp = '', privateIp = '' } = await req.json().catch(() => ({})) as any;
      const pub = String(publicIp).trim(), priv = String(privateIp).trim();
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };
      if (!isIpv4OrEmpty(pub) || !isIpv4OrEmpty(priv)) return { status: 400, jsonBody: { error: 'Enter valid IPv4 addresses (e.g. 18.217.10.25).' } };

      let a: any;
      try { a = await labAssignmentsV2Table().getEntity(courseId, user.email); } catch { return { status: 403, jsonBody: { error: 'You are not assigned to a pod.' } }; }
      const templateKey = a.templateKey as string, podKey = a.podKey as string;
      if (!await getCloudAccess(templateKey, podKey)) return { status: 400, jsonBody: { error: 'Cloud access is not enabled for your pod.' } };

      const now = new Date().toISOString();
      await cloudInstancesTable().upsertEntity({
        partitionKey: templateKey, rowKey: podKey, publicIp: pub, privateIp: priv,
        updatedByName: `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.username, updatedByEmail: user.email, updatedAt: now,
      }, 'Replace');
      return { status: 200, jsonBody: { ok: true, publicIp: pub, privateIp: priv, updatedAt: now } };
    } catch (e: any) { return { status: 500, jsonBody: { error: e?.message ?? 'Server error' } }; }
  },
});
