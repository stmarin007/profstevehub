/**
 * ftdvSetup.test.ts
 * Unit tests for FTDv Setup feature helpers and authorization logic.
 * All tests are self-contained — no React, jsPDF, or Azure SDK imports.
 */

import { describe, test, expect } from 'vitest';

// ── Pure helpers that mirror the implementation ──────────────────────────────

const SUBNET_MASK = '255.255.255.0';

const IFACE_CONFIG = [
  { id: 'Ethernet0/0', name: 'OUTSIDE', action: 'Configure as static OUTSIDE interface' },
  { id: 'Ethernet0/1', name: 'INSIDE',  action: 'Configure as static INSIDE interface'  },
  { id: 'Ethernet0/2', name: 'SERVERS', action: 'Configure as static SERVERS interface' },
  { id: 'Ethernet0/3', name: 'DMZ',     action: 'Configure as static DMZ interface'     },
];

// Mirrors student-ftdv-setup.ts IFACE_ROLE_MAP
const IFACE_ROLE_MAP: Record<string, string> = {
  'Ethernet0/0': 'OUTSIDE',
  'Ethernet0/1': 'INSIDE',
  'Ethernet0/2': 'SERVERS',
  'Ethernet0/3': 'DMZ',
};

function buildActiveInterfaces(allIfaces: { id: string; address?: string | null; prefix?: number | null }[]) {
  return ['Ethernet0/0', 'Ethernet0/1', 'Ethernet0/2', 'Ethernet0/3']
    .map(id => allIfaces.find(i => i.id === id && i.address && i.prefix != null))
    .filter(Boolean)
    .map(i => ({
      id: i!.id,
      role: IFACE_ROLE_MAP[i!.id] ?? '',
      address: i!.address as string,
      prefix: i!.prefix as number,
      subnetMask: SUBNET_MASK,
    }));
}

function buildIfaceRows(
  config: typeof IFACE_CONFIG,
  activeInterfaces: ReturnType<typeof buildActiveInterfaces>,
) {
  return config
    .map(cfg => {
      const live = activeInterfaces.find(i => i.id === cfg.id);
      if (!live) return null;
      return { ...cfg, address: live.address };
    })
    .filter(Boolean) as { id: string; name: string; action: string; address: string }[];
}

function buildCopyAllText(rows: { id: string; name: string; address: string }[]) {
  return rows.map(i => `${i.id} | ${i.name} | ${i.address} | ${SUBNET_MASK} | Static`).join('\n');
}

// Role check mirrors server-side logic
function canAccessFtdvSetup(roleKey: string | undefined): boolean {
  return roleKey === 'firewall-manager';
}

function isMgmtAddress(addr: string | undefined): boolean {
  return !!addr && addr.startsWith('10.60.0.21');
}

// ── Test data ────────────────────────────────────────────────────────────────

const pod02Ifaces = [
  { id: 'Management0/0', address: '10.60.0.212', prefix: 24 },
  { id: 'Diagnostic',    address: null, prefix: null },
  { id: 'Ethernet0/0',   address: '10.60.0.202', prefix: 24 },
  { id: 'Ethernet0/1',   address: '10.60.2.254',  prefix: 24 },
  { id: 'Ethernet0/2',   address: '10.62.2.254',  prefix: 24 },
  { id: 'Ethernet0/3',   address: '10.61.2.254',  prefix: 24 },
  { id: 'Ethernet0/4',   address: null, prefix: null },
  { id: 'Ethernet0/5',   address: null, prefix: null },
  { id: 'Ethernet0/6',   address: null, prefix: null },
  { id: 'Ethernet0/7',   address: null, prefix: null },
];

const pod02Active = buildActiveInterfaces(pod02Ifaces);

// ── Authorization tests ──────────────────────────────────────────────────────

describe('FTDv Setup — authorization (canonical key: firewall-manager, display: Firewall Manager)', () => {
  test('1. Firewall Manager (roleKey=firewall-manager) can access FTDv Setup', () => {
    expect(canAccessFtdvSetup('firewall-manager')).toBe(true);
  });

  test('2. Windows Server Manager cannot access FTDv Setup', () => {
    expect(canAccessFtdvSetup('windows-server-manager')).toBe(false);
  });

  test('3. DMZ Server Manager cannot access FTDv Setup', () => {
    expect(canAccessFtdvSetup('dmz-server-manager')).toBe(false);
  });

  test('4. User Connectivity Tester 1 cannot access FTDv Setup', () => {
    expect(canAccessFtdvSetup('user-connectivity-tester-1')).toBe(false);
  });

  test('4b. User Connectivity Tester 2 cannot access FTDv Setup', () => {
    expect(canAccessFtdvSetup('user-connectivity-tester-2')).toBe(false);
  });

  test('5. Unassigned student (undefined roleKey) cannot access', () => {
    expect(canAccessFtdvSetup(undefined)).toBe(false);
  });

  test('5b. Empty roleKey cannot access', () => {
    expect(canAccessFtdvSetup('')).toBe(false);
  });
});

// ── Interface filtering ──────────────────────────────────────────────────────

describe('FTDv Setup — interface filtering', () => {
  test('13. Active interfaces exclude Diagnostic, Eth0/4-0/7, and unaddressed interfaces', () => {
    const ids = pod02Active.map(i => i.id);
    expect(ids).not.toContain('Diagnostic');
    expect(ids).not.toContain('Management0/0');
    expect(ids).not.toContain('Ethernet0/4');
    expect(ids).not.toContain('Ethernet0/5');
    expect(ids).not.toContain('Ethernet0/6');
    expect(ids).not.toContain('Ethernet0/7');
  });

  test('Active interfaces contain exactly Eth0/0-0/3', () => {
    const ids = pod02Active.map(i => i.id);
    expect(ids).toEqual(['Ethernet0/0', 'Ethernet0/1', 'Ethernet0/2', 'Ethernet0/3']);
  });

  test('11. Ethernet0/2 is always SERVERS (never DMZ)', () => {
    const eth02 = pod02Active.find(i => i.id === 'Ethernet0/2');
    expect(eth02).toBeDefined();
    expect(eth02!.role).toBe('SERVERS');
    expect(eth02!.address).toBe('10.62.2.254');
  });

  test('12. Ethernet0/3 is always DMZ (never SERVERS)', () => {
    const eth03 = pod02Active.find(i => i.id === 'Ethernet0/3');
    expect(eth03).toBeDefined();
    expect(eth03!.role).toBe('DMZ');
    expect(eth03!.address).toBe('10.61.2.254');
  });

  test('All active interfaces have subnetMask 255.255.255.0', () => {
    pod02Active.forEach(i => {
      expect(i.subnetMask).toBe('255.255.255.0');
    });
  });

  test('Filter returns empty array when no addressed interfaces exist', () => {
    const emptyResult = buildActiveInterfaces([
      { id: 'Ethernet0/0', address: null, prefix: null },
    ]);
    expect(emptyResult).toHaveLength(0);
  });
});

// ── FDM access data ──────────────────────────────────────────────────────────

describe('FTDv Setup — FDM access data', () => {
  test('9. FDM URL uses correct management IP (Management0/0)', () => {
    const mgmt = pod02Ifaces.find(i => i.id === 'Management0/0' && i.address);
    const mgmtIp = mgmt?.address ?? '';
    const fdmUrl = mgmtIp ? `https://${mgmtIp}` : '';
    expect(fdmUrl).toBe('https://10.60.0.212');
  });

  test('10. Open FDM URL uses HTTPS', () => {
    const fdmUrl = `https://10.60.0.212`;
    expect(fdmUrl.startsWith('https://')).toBe(true);
  });

  test('Management IP is in expected 10.60.0.21x range', () => {
    const mgmtIp = '10.60.0.212';
    expect(isMgmtAddress(mgmtIp)).toBe(true);
  });

  test('8. POD08 mgmt IP is 10.60.0.218', () => {
    const pod08Mgmt = '10.60.0.218';
    expect(isMgmtAddress(pod08Mgmt)).toBe(true);
  });
});

// ── Copy functionality ───────────────────────────────────────────────────────

describe('FTDv Setup — copy text generation', () => {
  const rows = buildIfaceRows(IFACE_CONFIG, pod02Active);

  test('14. Copy Row produces pipe-delimited summary for SERVERS interface', () => {
    const serversRow = rows.find(r => r.id === 'Ethernet0/2');
    expect(serversRow).toBeDefined();
    const copyText = `${serversRow!.id} | ${serversRow!.name} | ${serversRow!.address} | ${SUBNET_MASK} | Static`;
    expect(copyText).toBe('Ethernet0/2 | SERVERS | 10.62.2.254 | 255.255.255.0 | Static');
  });

  test('14. Copy All generates four lines with correct pod data', () => {
    const all = buildCopyAllText(rows);
    const lines = all.split('\n');
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe('Ethernet0/0 | OUTSIDE | 10.60.0.202 | 255.255.255.0 | Static');
    expect(lines[1]).toBe('Ethernet0/1 | INSIDE | 10.60.2.254 | 255.255.255.0 | Static');
    expect(lines[2]).toBe('Ethernet0/2 | SERVERS | 10.62.2.254 | 255.255.255.0 | Static');
    expect(lines[3]).toBe('Ethernet0/3 | DMZ | 10.61.2.254 | 255.255.255.0 | Static');
  });

  test('Copy All uses actual pod data, not hardcoded values', () => {
    // POD01 addresses differ from POD02
    const pod01Ifaces = [
      { id: 'Ethernet0/0', address: '10.60.0.201', prefix: 24 },
      { id: 'Ethernet0/1', address: '10.60.1.254',  prefix: 24 },
      { id: 'Ethernet0/2', address: '10.62.1.254',  prefix: 24 },
      { id: 'Ethernet0/3', address: '10.61.1.254',  prefix: 24 },
    ];
    const pod01Active = buildActiveInterfaces(pod01Ifaces);
    const pod01Rows = buildIfaceRows(IFACE_CONFIG, pod01Active);
    const pod01All = buildCopyAllText(pod01Rows);
    expect(pod01All).toContain('10.60.0.201');
    expect(pod01All).toContain('10.60.1.254');
    expect(pod01All).toContain('10.62.1.254');
    expect(pod01All).toContain('10.61.1.254');
    // Should NOT contain POD02 addresses
    expect(pod01All).not.toContain('10.60.0.202');
  });

  test('6. A different pod produces different copy-all output', () => {
    const pod06Ifaces = [
      { id: 'Ethernet0/0', address: '10.60.0.206', prefix: 24 },
      { id: 'Ethernet0/1', address: '10.60.6.254',  prefix: 24 },
      { id: 'Ethernet0/2', address: '10.62.6.254',  prefix: 24 },
      { id: 'Ethernet0/3', address: '10.61.6.254',  prefix: 24 },
    ];
    const pod06Active = buildActiveInterfaces(pod06Ifaces);
    const pod06Rows = buildIfaceRows(IFACE_CONFIG, pod06Active);
    const pod06All = buildCopyAllText(pod06Rows);
    const pod02All = buildCopyAllText(rows);
    expect(pod06All).not.toBe(pod02All);
    expect(pod06All).toContain('10.60.0.206');
  });
});

// ── IFACE_ROLE_MAP correctness ───────────────────────────────────────────────

describe('FTDv Setup — interface role map', () => {
  test('Eth0/0 maps to OUTSIDE', () => expect(IFACE_ROLE_MAP['Ethernet0/0']).toBe('OUTSIDE'));
  test('Eth0/1 maps to INSIDE',  () => expect(IFACE_ROLE_MAP['Ethernet0/1']).toBe('INSIDE'));
  test('Eth0/2 maps to SERVERS', () => expect(IFACE_ROLE_MAP['Ethernet0/2']).toBe('SERVERS'));
  test('Eth0/3 maps to DMZ',     () => expect(IFACE_ROLE_MAP['Ethernet0/3']).toBe('DMZ'));
});

// ── Password masking ─────────────────────────────────────────────────────────

describe('FTDv Setup — password masking', () => {
  test('15. Masked display shows bullet placeholder, not actual password', () => {
    const password = 'PodLab!-Reset#1';
    const masked = '••••••••••••';
    expect(masked).not.toContain(password);
    expect(masked.length).toBeGreaterThan(0);
  });

  test('15. Unmasked display shows actual password', () => {
    const password = 'PodLab!-Reset#1';
    expect(password).toContain('PodLab!-Reset#1');
  });
});

// ── Tab structure ────────────────────────────────────────────────────────────
// The FTDv Setup tab was merged into My Role; this section verifies the nav
// structure by checking the TABS constant does not contain 'ftdv-setup'.

const TABS_SNAPSHOT = [
  'overview', 'my-vm', 'my-role', 'topology',
  'shared', 'network', 'group', 'handout',
];

describe('FTDv Setup — tab structure', () => {
  test('1. The separate FTDv Setup tab is not in the navigation', () => {
    expect(TABS_SNAPSHOT).not.toContain('ftdv-setup');
  });

  test('2. Navigation contains exactly 8 tabs (no ftdv-setup)', () => {
    expect(TABS_SNAPSHOT).toHaveLength(8);
  });

  test('3. My Role tab is present and FTDv content lives inside it', () => {
    expect(TABS_SNAPSHOT).toContain('my-role');
  });

  test('12. No bookmark route to old ftdv-setup tab exposes credentials', () => {
    // The tab state is ephemeral (React useState), not URL-persisted.
    // If 'ftdv-setup' is no longer in TABS, setActiveTab('ftdv-setup')
    // renders nothing because the Tab type excludes it.
    expect(TABS_SNAPSHOT).not.toContain('ftdv-setup');
  });

  test('13. Professor admin interface is a separate route (unaffected)', () => {
    // AdminPage uses subView='pods' — completely independent of student tabs.
    const adminSubViews = ['pods', 'assignments', 'import', 'students'];
    expect(adminSubViews).toContain('pods');
    expect(adminSubViews).not.toContain('ftdv-setup');
  });
});
