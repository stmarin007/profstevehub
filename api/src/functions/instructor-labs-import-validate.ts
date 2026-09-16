import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

app.http('instructor-labs-import-validate', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/labs/import-validate',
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

      const warnings: string[] = [];
      const errors: string[] = [];

      // Validate top-level required fields
      if (!body.schemaVersion) errors.push('Missing schemaVersion');
      if (!body.importKey) errors.push('Missing importKey');
      if (!body.courseAssociation) errors.push('Missing courseAssociation');
      if (!body.template) errors.push('Missing template object');

      if (errors.length > 0) {
        return { status: 400, jsonBody: { valid: false, errors } };
      }

      const { template } = body;

      if (!template.key) errors.push('Missing template.key');
      if (!template.name) warnings.push('Missing template.name — will use key as name');
      if (!Array.isArray(template.roles) || template.roles.length === 0) {
        errors.push('template.roles must be a non-empty array');
      }
      if (!template.credentialProfiles || typeof template.credentialProfiles !== 'object') {
        errors.push('Missing template.credentialProfiles');
      }
      if (!Array.isArray(template.pods) || template.pods.length === 0) {
        errors.push('template.pods must be a non-empty array');
      }

      if (errors.length > 0) {
        return { status: 400, jsonBody: { valid: false, errors } };
      }

      // Validate pods
      const podKeys = new Set<string>();
      let studentPodCount = 0;
      let profOnlyPodCount = 0;
      let devicesTotal = 0;
      const mediaFiles: string[] = [];

      for (const pod of template.pods) {
        if (!pod.key) {
          errors.push(`Pod missing key: ${JSON.stringify(pod).slice(0, 60)}`);
          continue;
        }
        if (!pod.name) warnings.push(`Pod '${pod.key}' missing name`);
        if (!Array.isArray(pod.devices)) {
          errors.push(`Pod '${pod.key}' missing devices array`);
          continue;
        }

        if (podKeys.has(pod.key)) {
          errors.push(`Duplicate pod key: '${pod.key}'`);
        }
        podKeys.add(pod.key);

        if (pod.professorOnly === true || pod.professorOnly === 'true') {
          profOnlyPodCount++;
        } else {
          studentPodCount++;
        }

        // Check duplicate device keys within pod
        const devKeys = new Set<string>();
        for (const dev of pod.devices) {
          if (!dev.key) { warnings.push(`Pod '${pod.key}': device missing key`); continue; }
          if (devKeys.has(dev.key)) {
            errors.push(`Pod '${pod.key}': duplicate device key '${dev.key}'`);
          }
          devKeys.add(dev.key);
          devicesTotal++;
        }

        // Note topology media files
        if (pod.topology?.mediaFile) {
          mediaFiles.push(pod.topology.mediaFile);
        }
      }

      if (mediaFiles.length > 0) {
        warnings.push(`Topology media files referenced (not verified here): ${mediaFiles.join(', ')}`);
      }

      if (errors.length > 0) {
        return { status: 400, jsonBody: { valid: false, errors, warnings } };
      }

      return {
        status: 200,
        jsonBody: {
          valid: true,
          preview: {
            templateKey: template.key,
            templateName: template.name ?? template.key,
            importKey: body.importKey,
            courseAssociation: body.courseAssociation,
            schemaVersion: body.schemaVersion,
            podCount: template.pods.length,
            studentPodCount,
            profOnlyPodCount,
            roleCount: template.roles.length,
            devicesTotal,
            mediaFiles,
            warnings,
          },
        },
      };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
