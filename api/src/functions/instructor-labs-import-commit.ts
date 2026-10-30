import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { v4 as uuidv4 } from 'uuid';
import {
  ensureTables,
  labTemplatesTable,
  labPodsV2Table,
  labImportRunsTable,
} from '../lib/db';
import { getSessionUser } from '../lib/auth';

app.http('instructor-labs-import-commit', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/labs/import-commit',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
      if (user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      let body: any;
      try {
        body = await req.json();
      } catch {
        return { status: 400, jsonBody: { error: 'Invalid JSON body' } };
      }

      const { templateJson, courseId, topologyUrls } = body;
      if (!templateJson) return { status: 400, jsonBody: { error: 'templateJson required' } };
      if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

      // Validate structure
      if (!templateJson.schemaVersion) return { status: 400, jsonBody: { error: 'Missing schemaVersion' } };
      if (!templateJson.importKey) return { status: 400, jsonBody: { error: 'Missing importKey' } };
      if (!templateJson.template?.key) return { status: 400, jsonBody: { error: 'Missing template.key' } };
      if (!Array.isArray(templateJson.template?.pods)) return { status: 400, jsonBody: { error: 'Missing template.pods' } };

      const { schemaVersion, importKey } = templateJson;
      const template = templateJson.template;
      const pods: any[] = template.pods ?? [];

      // Guard: a template key already owned by ANOTHER course must never be overwritten
      try {
        const existingTpl = await labTemplatesTable().getEntity<any>('templates', template.key);
        if (existingTpl?.courseId && existingTpl.courseId !== courseId) {
          return { status: 409, jsonBody: { error: `Template key '${template.key}' already belongs to another course (${existingTpl.courseId}). Use a unique template.key for this course.` } };
        }
      } catch { /* new template key — fine */ }

      // Write LabTemplates entity (upsert — supports re-import)
      await labTemplatesTable().upsertEntity({
        partitionKey: 'templates',
        rowKey: template.key,
        name: template.name ?? template.key,
        status: template.status ?? 'active',
        importKey,
        schemaVersion: String(schemaVersion),
        courseId,
        rolesJson: JSON.stringify(template.roles ?? []),
        credentialProfilesJson: JSON.stringify(template.credentialProfiles ?? {}),
        assignmentRulesJson: JSON.stringify(template.assignmentRules ?? {}),
        // Optional student-facing notes (e.g. team collaboration rules) shown on My Role
        studentNotesJson: JSON.stringify(Array.isArray(template.studentNotes) ? template.studentNotes : []),
        // Optional: prefill the jump VM username in downloaded .rdp files
        rdpPrefillUsername: String(template.rdpPrefillUsername === true),
        importedAt: new Date().toISOString(),
      }, 'Replace');

      // Write each pod
      let podsImported = 0;
      for (const pod of pods) {
        if (!pod.key) continue;

        // Try full path first, then basename (browser uploads strip directory prefix)
        const mediaFile = pod.topology?.mediaFile ?? '';
        const mediaBasename = mediaFile.split('/').pop() ?? mediaFile;
        const resolvedTopologyUrl =
          topologyUrls && (
            topologyUrls[mediaFile] ||
            topologyUrls[mediaBasename] ||
            topologyUrls[mediaBasename.toLowerCase()] ||
            ''
          );

        // Preserve an existing ready topology URL when this import run doesn't supply one.
        // This makes re-importing safe: the user doesn't need to re-upload topology images.
        let finalTopologyUrl   = resolvedTopologyUrl || '';
        let finalTopologyStatus = resolvedTopologyUrl ? 'ready' : (pod.topology?.status ?? 'pending');
        if (!resolvedTopologyUrl) {
          try {
            const existing = await labPodsV2Table().getEntity(template.key, pod.key) as any;
            if (existing?.topologyStatus === 'ready' && existing?.topologyImageUrl) {
              finalTopologyUrl    = existing.topologyImageUrl;
              finalTopologyStatus = 'ready';
            }
          } catch {
            // Pod doesn't exist yet — first import, fine to proceed with defaults
          }
        }

        const roleSlotKeys: string[] = (pod.roleSlots ?? []).map((rs: any) => rs.roleKey);

        await labPodsV2Table().upsertEntity({
          partitionKey: template.key,
          rowKey: pod.key,
          name: pod.name ?? pod.key,
          professorOnly: String(pod.professorOnly ?? false),
          studentAssignable: String(pod.studentAssignable ?? !(pod.professorOnly ?? false)),
          status: pod.status ?? 'active',
          topologyStatus: finalTopologyStatus,
          topologyImageUrl: finalTopologyUrl,
          domain: pod.domain ?? '',
          networksJson: JSON.stringify(pod.networks ?? []),
          devicesJson: JSON.stringify(pod.devices ?? []),
          roleSlotKeysJson: JSON.stringify(roleSlotKeys),
          maintenanceMessage: '',
        }, 'Replace');

        podsImported++;
      }

      // Write import run record
      const runId = uuidv4();
      const runAt = new Date().toISOString();
      const report = {
        podCount: pods.length,
        podsImported,
        templateKey: template.key,
        courseId,
        importKey,
        runAt,
      };

      await labImportRunsTable().createEntity({
        partitionKey: 'imports',
        rowKey: runId,
        importKey,
        templateKey: template.key,
        status: 'success',
        courseId,
        runAt,
        byEmail: user.email,
        reportJson: JSON.stringify(report),
      });

      return {
        status: 200,
        jsonBody: {
          success: true,
          templateKey: template.key,
          podsImported,
          report,
        },
      };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
