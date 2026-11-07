/**
 * Per-pod cloud access (ADDITIVE) — e.g. CYBR 4310 AWS console logins, subnets and the
 * student-created EC2 instance. Stored in SEPARATE tables so lab re-imports (which replace
 * pod rows) can never wipe it, and nothing else in Lab Pods changes.
 *
 *   LabPodCloudAccess     PK = templateKey  RK = podKey   accessJson  (set by instructor patch)
 *   LabPodCloudInstances  PK = templateKey  RK = podKey   publicIp, privateIp, updatedByName, updatedAt (set by pod members)
 */
import { getTableClient } from './db';

export const cloudAccessTable    = () => getTableClient('LabPodCloudAccess');
export const cloudInstancesTable = () => getTableClient('LabPodCloudInstances');

let ready = false;
export async function ensureCloudTables() {
  if (ready) return;
  for (const t of ['LabPodCloudAccess', 'LabPodCloudInstances']) {
    try { await getTableClient(t).createTable(); } catch (e: any) { if (e?.statusCode !== 409) throw e; }
  }
  ready = true;
}

export async function getCloudAccess(templateKey: string, podKey: string): Promise<any | null> {
  try {
    const e = await cloudAccessTable().getEntity<any>(templateKey, podKey);
    return JSON.parse(e.accessJson ?? 'null');
  } catch { return null; }
}

export async function getCloudInstance(templateKey: string, podKey: string): Promise<any | null> {
  try {
    const e = await cloudInstancesTable().getEntity<any>(templateKey, podKey);
    return { publicIp: e.publicIp ?? '', privateIp: e.privateIp ?? '', updatedByName: e.updatedByName ?? '', updatedAt: e.updatedAt ?? '' };
  } catch { return null; }
}

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
export const isIpv4OrEmpty = (s: string) => s === '' || IPV4.test(s);
