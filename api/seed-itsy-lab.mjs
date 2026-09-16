#!/usr/bin/env node
/**
 * ITSY Lab Template Seed Script
 * Reads itsy2310-lab-template.json and writes to Azure Table Storage.
 * Run: STORAGE_CONNECTION_STRING="..." node seed-itsy-lab.mjs
 */

import { TableClient, TableServiceClient } from '@azure/data-tables';
import { BlobServiceClient } from '@azure/storage-blob';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { randomUUID } from 'crypto';

const conn = process.env.STORAGE_CONNECTION_STRING;
if (!conn) { console.error('ERROR: Set STORAGE_CONNECTION_STRING env var'); process.exit(1); }

const IMPORT_DIR = '/Users/stmarin/Desktop/ProfSteve-Hub-ITSY2310-Import';
const TEMPLATE_FILE = IMPORT_DIR + '/itsy2310-lab-template.json';
const COURSE_ID = 'sec-ns1-f26';
const INSTRUCTOR_EMAIL = 'instructor@profstevehub.com';

async function ensureTables(names) {
  const svc = TableServiceClient.fromConnectionString(conn);
  for (const name of names) {
    try { await svc.createTable(name); console.log('Table ready: ' + name); }
    catch (e) { if (e.statusCode !== 409) throw e; console.log('Table exists: ' + name); }
  }
}

function tbl(name) { return TableClient.fromConnectionString(conn, name); }

async function uploadTopologyImages(pods) {
  const blobSvc = BlobServiceClient.fromConnectionString(conn);
  const container = blobSvc.getContainerClient('resources');
  try { await container.createIfNotExists({ access: 'blob' }); } catch {}

  const urlMap = {};
  for (const pod of pods) {
    if (!pod.topology?.mediaFile) continue;
    const localFile = IMPORT_DIR + '/' + pod.topology.mediaFile;
    try {
      const data = readFileSync(localFile);
      const blobName = 'pod-topology/' + pod.key + '-topology.png';
      const blockClient = container.getBlockBlobClient(blobName);
      await blockClient.uploadData(data, { blobHTTPHeaders: { blobContentType: 'image/png' } });
      urlMap[pod.topology.mediaFile] = blockClient.url;
      console.log('Uploaded: ' + pod.name + ' -> ' + blockClient.url);
    } catch (e) {
      console.warn('  Could not upload topology for ' + pod.name + ': ' + e.message);
    }
  }
  return urlMap;
}

async function main() {
  console.log('ProfSteve Hub — ITSY Lab Template Seed\n');
  const data = JSON.parse(readFileSync(TEMPLATE_FILE, 'utf-8'));
  const { importKey, schemaVersion, template } = data;
  console.log('Template: ' + template.name);
  console.log('Import key: ' + importKey + '\n');

  await ensureTables(['LabTemplates','LabPodsV2','LabAssignmentsV2','LabAssignmentAudit','LabImportRuns']);

  console.log('\nUploading topology images...');
  const topologyUrls = await uploadTopologyImages(template.pods);

  console.log('\nWriting template...');
  await tbl('LabTemplates').upsertEntity({
    partitionKey: 'templates', rowKey: template.key,
    name: template.name, status: template.status ?? 'active',
    importKey, schemaVersion, courseId: COURSE_ID,
    rolesJson: JSON.stringify(template.roles ?? []),
    credentialProfilesJson: JSON.stringify(template.credentialProfiles ?? {}),
    assignmentRulesJson: JSON.stringify(template.assignmentRules ?? {}),
    importedAt: new Date().toISOString(),
  }, 'Replace');

  console.log('Writing pods...');
  for (const pod of template.pods) {
    const topologyUrl = topologyUrls[pod.topology?.mediaFile] ?? '';
    const roleSlotKeys = (pod.roleSlots ?? []).map(rs => rs.roleKey);
    await tbl('LabPodsV2').upsertEntity({
      partitionKey: template.key, rowKey: pod.key,
      name: pod.name,
      professorOnly: String(pod.professorOnly ?? false),
      studentAssignable: String(pod.studentAssignable ?? !pod.professorOnly),
      status: pod.status ?? 'active',
      topologyStatus: pod.topology?.status ?? 'pending',
      topologyImageUrl: topologyUrl,
      domain: pod.domain ?? '',
      networksJson: JSON.stringify(pod.networks ?? []),
      devicesJson: JSON.stringify(pod.devices ?? []),
      roleSlotKeysJson: JSON.stringify(roleSlotKeys),
      maintenanceMessage: '',
    }, 'Replace');
    console.log('  ' + pod.name + ' (professorOnly=' + (pod.professorOnly ?? false) + ')');
  }

  await tbl('LabImportRuns').upsertEntity({
    partitionKey: 'imports', rowKey: randomUUID(),
    importKey, templateKey: template.key, status: 'success',
    courseId: COURSE_ID, runAt: new Date().toISOString(),
    byEmail: INSTRUCTOR_EMAIL,
    reportJson: JSON.stringify({ podCount: template.pods.length }),
  }, 'Replace');

  console.log('\nSeed complete!');
  console.log('  Template key: ' + template.key);
  console.log('  Course: ' + COURSE_ID);
  console.log('  Pods: ' + template.pods.length);
  console.log('  Roles: ' + template.roles.length);
}

main().catch(e => { console.error('SEED FAILED:', e.message); process.exit(1); });
