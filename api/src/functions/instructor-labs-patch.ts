import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import {
  ensureTables,
  labTemplatesTable,
  labPodsV2Table,
  labImportRunsTable,
} from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { v4 as uuidv4 } from 'uuid';
import { cloudAccessTable, ensureCloudTables } from '../lib/labCloud';

/**
 * POST /api/instructor/labs/patch
 *
 * Applies a targeted patch to an existing lab template and/or its pods
 * WITHOUT a full re-import. Safe for live classes — never touches assignments,
 * topology images, grades, enrollments, or any other production data.
 *
 * Patch JSON format:
 * {
 *   "schemaVersion": "1.0.0",
 *   "patchKey": "unique-id-for-this-patch",
 *   "templateKey": "itsy2310-firewalls-network-security",
 *   "description": "Human-readable description",
 *   "ops": [
 *     {
 *       "type": "upsert-credential-profile",
 *       "profileKey": "windowsServer",
 *       "username": "Administrator",
 *       "password": "PodLab!-Reset#",
 *       "visibility": "authorized-pod-members"
 *     },
 *     {
 *       "type": "update-device-credential-profile",
 *       "deviceType": "windows-server",
 *       "toProfile": "windowsServer"
 *     }
 *   ]
 * }
 *
 * Supported op types:
 *   upsert-credential-profile   — add or update a named credential profile on the template
 *   delete-credential-profile   — remove a named credential profile
 *   update-device-credential-profile — for all pods, update devices matching `deviceType` to use `toProfile`
 *   update-device-field         — for all pods, set `field` = `value` on devices matching `deviceType`
 *   set-pod-cloud-access        — per pod cloud info (AWS console login, subnet, EC2 instance spec):
 *        { "type": "set-pod-cloud-access", "pods": [ { "podKey": "pod01", "access": { … } } ] }
 *        Stored in LabPodCloudAccess (separate table) — survives re-imports, touches nothing else.
 *
 * Instead of "templateKey", a patch may give "courseId" — the course's lab template is resolved automatically.
 */
app.http('instructor-labs-patch', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'instructor/labs/patch',
  handler: async (req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      await ensureTables();
      const user = await getSessionUser(req);
      if (!user) return { status: 401, jsonBody: { error: 'Unauthorized' } };
      if (user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

      let patch: any;
      try { patch = await req.json(); } catch {
        return { status: 400, jsonBody: { error: 'Invalid JSON body' } };
      }

      const { ops, patchKey, description } = patch;
      let templateKey: string = patch.templateKey ?? '';
      // Optional: resolve the template from a courseId
      if (!templateKey && typeof patch.courseId === 'string' && patch.courseId) {
        for await (const t of labTemplatesTable().listEntities({ queryOptions: { filter: `PartitionKey eq 'templates'` } })) {
          if ((t as any).courseId === patch.courseId) { templateKey = t.rowKey as string; break; }
        }
        if (!templateKey) return { status: 404, jsonBody: { error: `No lab template found for course '${patch.courseId}'` } };
      }
      if (!templateKey) return { status: 400, jsonBody: { error: 'templateKey (or courseId) required' } };
      if (!Array.isArray(ops) || ops.length === 0) return { status: 400, jsonBody: { error: 'ops array required and must not be empty' } };

      const dryRun = req.query.get('dryRun') === 'true';

      // ── Load existing template ──────────────────────────────────────────────
      let templateRow: any;
      try {
        templateRow = await labTemplatesTable().getEntity('templates', templateKey);
      } catch {
        return { status: 404, jsonBody: { error: `Template '${templateKey}' not found` } };
      }

      let credProfiles: Record<string, any> = {};
      try { credProfiles = JSON.parse(templateRow.credentialProfilesJson ?? '{}'); } catch {}

      // ── Load all pods for this template ────────────────────────────────────
      const podRows: any[] = [];
      for await (const pod of labPodsV2Table().listEntities({
        queryOptions: { filter: `PartitionKey eq '${templateKey}'` },
      })) {
        podRows.push(pod);
      }

      // ── Apply ops — track what changed ─────────────────────────────────────
      const report: { op: string; detail: string }[] = [];
      const podChanges: Map<string, any[]> = new Map(); // podKey → updated devices array
      const cloudWrites: Map<string, any> = new Map();  // podKey → cloud access object

      for (const op of ops) {
        switch (op.type) {

          case 'upsert-credential-profile': {
            const { profileKey, username, password, visibility } = op;
            if (!profileKey) { report.push({ op: op.type, detail: 'SKIP: missing profileKey' }); break; }
            const existing = credProfiles[profileKey];
            credProfiles[profileKey] = {
              username: username ?? existing?.username ?? '',
              password: password ?? existing?.password ?? '',
              visibility: visibility ?? existing?.visibility ?? 'authorized-pod-members',
            };
            report.push({ op: op.type, detail: `profile "${profileKey}" → username="${username}" [password REDACTED]${dryRun ? ' (dry-run)' : ''}` });
            break;
          }

          case 'delete-credential-profile': {
            const { profileKey } = op;
            if (!profileKey) { report.push({ op: op.type, detail: 'SKIP: missing profileKey' }); break; }
            if (credProfiles[profileKey]) {
              delete credProfiles[profileKey];
              report.push({ op: op.type, detail: `profile "${profileKey}" deleted${dryRun ? ' (dry-run)' : ''}` });
            } else {
              report.push({ op: op.type, detail: `profile "${profileKey}" not found — no change` });
            }
            break;
          }

          case 'update-device-credential-profile': {
            const { deviceType, toProfile } = op;
            if (!deviceType || !toProfile) { report.push({ op: op.type, detail: 'SKIP: missing deviceType or toProfile' }); break; }
            let totalUpdated = 0;
            for (const pod of podRows) {
              let devices: any[] = [];
              try { devices = JSON.parse(pod.devicesJson ?? '[]'); } catch {}
              let changed = false;
              for (const dev of devices) {
                if (dev.type === deviceType && dev.credentialsProfile !== toProfile) {
                  dev.credentialsProfile = toProfile;
                  changed = true;
                  totalUpdated++;
                }
              }
              if (changed) podChanges.set(pod.rowKey as string, devices);
            }
            report.push({ op: op.type, detail: `deviceType="${deviceType}" → credentialsProfile="${toProfile}" on ${totalUpdated} device(s) across ${podChanges.size} pod(s)${dryRun ? ' (dry-run)' : ''}` });
            break;
          }

          case 'update-device-field': {
            const { deviceType, field, value } = op;
            if (!deviceType || !field) { report.push({ op: op.type, detail: 'SKIP: missing deviceType or field' }); break; }
            let totalUpdated = 0;
            for (const pod of podRows) {
              let devices: any[] = [];
              try { devices = JSON.parse(pod.devicesJson ?? '[]'); } catch {}
              let changed = false;
              for (const dev of devices) {
                if (dev.type === deviceType && dev[field] !== value) {
                  dev[field] = value;
                  changed = true;
                  totalUpdated++;
                }
              }
              if (changed) {
                const existing = podChanges.get(pod.rowKey as string);
                podChanges.set(pod.rowKey as string, existing ?? devices);
              }
            }
            report.push({ op: op.type, detail: `deviceType="${deviceType}" field="${field}"="${value}" on ${totalUpdated} device(s)${dryRun ? ' (dry-run)' : ''}` });
            break;
          }

          case 'update-pod-device-field': {
            // Targets ONE specific pod + ONE specific device by key — safest possible update
            const { podKey: targetPodKey, deviceKey: targetDeviceKey, field, value } = op;
            if (!targetPodKey || !targetDeviceKey || !field) {
              report.push({ op: op.type, detail: 'SKIP: missing podKey, deviceKey, or field' });
              break;
            }
            const pod = podRows.find((p: any) => (p.rowKey as string) === targetPodKey);
            if (!pod) {
              report.push({ op: op.type, detail: `SKIP: pod "${targetPodKey}" not found in template "${templateKey}"` });
              break;
            }
            let devices: any[] = [];
            try { devices = JSON.parse(pod.devicesJson ?? '[]'); } catch {}
            const dev = devices.find((d: any) => d.key === targetDeviceKey);
            if (!dev) {
              report.push({ op: op.type, detail: `SKIP: device "${targetDeviceKey}" not found in pod "${targetPodKey}"` });
              break;
            }
            dev[field] = value;
            // Merge with any existing device-level changes for this pod
            const existingDevices = podChanges.get(targetPodKey);
            if (existingDevices) {
              const idx = existingDevices.findIndex((d: any) => d.key === targetDeviceKey);
              if (idx >= 0) existingDevices[idx] = dev;
              else existingDevices.push(dev);
            } else {
              podChanges.set(targetPodKey, devices);
            }
            report.push({ op: op.type, detail: `pod="${targetPodKey}" device="${targetDeviceKey}" field="${field}" set${dryRun ? ' (dry-run)' : ''}` });
            break;
          }

          case 'set-pod-cloud-access': {
            const items: any[] = Array.isArray(op.pods) ? op.pods : [];
            if (items.length === 0) { report.push({ op: op.type, detail: 'SKIP: "pods" array is empty' }); break; }
            // Pod number of a pod row = the last number in its key (or name), e.g. "cybr4310-pod-07" → 7
            const podNum = (p: any): number | null => {
              const m = String(p.rowKey).match(/(\d+)(?!.*\d)/) ?? String(p.name ?? '').match(/(\d+)(?!.*\d)/);
              return m ? Number(m[1]) : null;
            };
            for (const item of items) {
              let key = String(item?.podKey ?? '');
              if (!podRows.some((p: any) => p.rowKey === key) && item?.podNumber != null) {
                const matches = podRows.filter((p: any) => podNum(p) === Number(item.podNumber));
                if (matches.length === 1) key = matches[0].rowKey as string;
                else if (matches.length > 1) { report.push({ op: op.type, detail: `SKIP: pod number ${item.podNumber} matches ${matches.length} pods (${matches.map((m: any) => m.rowKey).join(', ')}) — use podKey` }); continue; }
              }
              if (!podRows.some((p: any) => p.rowKey === key)) { report.push({ op: op.type, detail: `SKIP: pod ${item?.podNumber != null ? `number ${item.podNumber}` : `"${key}"`} not found in template "${templateKey}" (pods: ${podRows.map((p: any) => p.rowKey).join(', ')})` }); continue; }
              if (!item.access || typeof item.access !== 'object') { report.push({ op: op.type, detail: `SKIP: pod "${key}" has no access object` }); continue; }
              cloudWrites.set(key, item.access);
              report.push({ op: op.type, detail: `pod="${key}" cloud access set (user="${item.access?.console?.username ?? ''}", subnet=${item.access?.subnet?.cidr ?? '—'}) [password REDACTED]${dryRun ? ' (dry-run)' : ''}` });
            }
            break;
          }

          default:
            report.push({ op: op.type, detail: `UNKNOWN op type — skipped` });
        }
      }

      // ── Commit writes (skip in dry-run) ────────────────────────────────────
      if (!dryRun) {
        // Update template credential profiles
        await labTemplatesTable().updateEntity({
          partitionKey: 'templates',
          rowKey: templateKey,
          credentialProfilesJson: JSON.stringify(credProfiles),
        }, 'Merge');

        // Update each modified pod
        for (const [podKey, devices] of podChanges.entries()) {
          await labPodsV2Table().updateEntity({
            partitionKey: templateKey,
            rowKey: podKey,
            devicesJson: JSON.stringify(devices),
          }, 'Merge');
        }

        // Per-pod cloud access (separate table)
        if (cloudWrites.size > 0) {
          await ensureCloudTables();
          for (const [podKey, access] of cloudWrites.entries()) {
            await cloudAccessTable().upsertEntity({ partitionKey: templateKey, rowKey: podKey, accessJson: JSON.stringify(access), updatedAt: new Date().toISOString() }, 'Replace');
          }
        }

        // Write audit record
        await labImportRunsTable().createEntity({
          partitionKey: 'imports',
          rowKey: uuidv4(),
          importKey: patchKey ?? 'manual-patch',
          templateKey,
          status: 'patch-success',
          courseId: templateRow.courseId ?? '',
          runAt: new Date().toISOString(),
          byEmail: user.email,
          reportJson: JSON.stringify({ ops: ops.length, podsPatched: podChanges.size + cloudWrites.size, report }),
        });
      }

      return {
        status: 200,
        jsonBody: {
          success: true,
          dryRun,
          templateKey,
          podsPatched: new Set([...podChanges.keys(), ...cloudWrites.keys()]).size,
          credentialProfilesUpdated: Object.keys(credProfiles),
          report,
        },
      };
    } catch (e: any) {
      return { status: 500, jsonBody: { error: e?.message } };
    }
  },
});
