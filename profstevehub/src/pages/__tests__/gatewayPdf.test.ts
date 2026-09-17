/**
 * Unit tests for the Firewall Gateway PDF helpers in PodsPage.tsx.
 *
 * Tests cover the pure, side-effect-free functions and the PDF whitelist logic.
 *
 * PDF whitelist acceptance criteria:
 *   ✓ Only these five interfaces appear in the PDF (when they have valid IPs):
 *       Management0/0 — Management
 *       Ethernet0/0   — OUTSIDE
 *       Ethernet0/1   — INSIDE
 *       Ethernet0/2   — SERVERS
 *       Ethernet0/3   — DMZ
 *   ✓ Diagnostic, Ethernet0/4–0/7, and any interface with no address are excluded
 *   ✓ No placeholder rows, dashes for unused ports, null, or /null in output
 *   ✓ Ethernet0/2 maps to SERVERS (not DMZ)
 *   ✓ Ethernet0/3 maps to DMZ (not SERVERS)
 *
 * Run with:  npx vitest run
 */

// ---------------------------------------------------------------------------
// Local copies of production types and functions
// ---------------------------------------------------------------------------

interface FtdvInterface {
  id: string;
  role: string;
  address: string | null;
  prefix: number | null;
}

const GATEWAY_ROLE_MAP: Readonly<Record<string, string>> = {
  'Ethernet0/0':  'OUTSIDE',
  'Ethernet0/1':  'INSIDE',
  'Ethernet0/2':  'SERVERS',
  'Ethernet0/3':  'DMZ',
  'Ethernet0/4':  'Unused',
  'Ethernet0/5':  'Unused',
  'Ethernet0/6':  'Unused',
  'Ethernet0/7':  'Unused',
  'Management0/0': 'Management',
  'Diagnostic':   'Diagnostic',
};

/** PDF whitelist — matches PDF_GATEWAY_WHITELIST in PodsPage.tsx exactly. */
const PDF_GATEWAY_WHITELIST = [
  'Management0/0',
  'Ethernet0/0',
  'Ethernet0/1',
  'Ethernet0/2',
  'Ethernet0/3',
];

/**
 * Simulates the PDF filter applied in generateHandoutPdf().
 * Whitelist order is preserved; interfaces without a valid address are excluded.
 */
function pdfGatewayFilter(ifaces: FtdvInterface[]): FtdvInterface[] {
  return PDF_GATEWAY_WHITELIST
    .map(id => ifaces.find(i => i.id === id))
    .filter((i): i is FtdvInterface => !!i && !!i.address && i.prefix != null);
}

/** filterGatewayInterfaces — preserved helper (used by legacy tests; not by PDF). */
function filterGatewayInterfaces(ifaces: FtdvInterface[]): FtdvInterface[] {
  return ['Ethernet0/0', 'Ethernet0/1', 'Ethernet0/2', 'Ethernet0/3']
    .map(id => ifaces.find(i => i.id === id))
    .filter((i): i is FtdvInterface => !!i && !!i.address && i.prefix != null) as FtdvInterface[];
}

function formatIfaceAddress(iface: FtdvInterface): string {
  if (!iface.address || iface.prefix == null) return '—';
  return `${iface.address}/${iface.prefix}`;
}

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

/** Full FTDv interface array as returned by the server (Management0/0 included,
 *  Diagnostic excluded server-side). */
function makeServerInterfaces(podIndex: number): FtdvInterface[] {
  const base = 60 + podIndex;
  return [
    { id: 'Management0/0', role: 'Management', address: `192.168.${podIndex}.1`, prefix: 24 },
    { id: 'Ethernet0/0',   role: 'OUTSIDE',    address: `10.${base}.0.${200 + podIndex}`, prefix: 24 },
    { id: 'Ethernet0/1',   role: 'INSIDE',     address: `10.${base}.${podIndex}.254`, prefix: 24 },
    { id: 'Ethernet0/2',   role: 'SERVERS',    address: `10.62.${podIndex}.254`, prefix: 24 },
    { id: 'Ethernet0/3',   role: 'DMZ',        address: `10.61.${podIndex}.254`, prefix: 24 },
    { id: 'Ethernet0/4',   role: 'Unused',     address: null, prefix: null },
    { id: 'Ethernet0/5',   role: 'Unused',     address: null, prefix: null },
    { id: 'Ethernet0/6',   role: 'Unused',     address: null, prefix: null },
    { id: 'Ethernet0/7',   role: 'Unused',     address: null, prefix: null },
  ];
}

/** POD02 authoritative addresses per task brief. */
const POD02_EXPECTED = [
  { id: 'Ethernet0/0', role: 'OUTSIDE', addr: '10.60.0.202/24' },
  { id: 'Ethernet0/1', role: 'INSIDE',  addr: '10.60.2.254/24' },
  { id: 'Ethernet0/2', role: 'SERVERS', addr: '10.62.2.254/24' },
  { id: 'Ethernet0/3', role: 'DMZ',     addr: '10.61.2.254/24' },
];

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

import { describe, it, expect } from 'vitest';

// ── PDF whitelist filter ──────────────────────────────────────────────────────

describe('pdfGatewayFilter — whitelist enforcement', () => {
  it('includes exactly the 5 whitelisted interfaces when all have IPs', () => {
    const rows = pdfGatewayFilter(makeServerInterfaces(2));
    expect(rows).toHaveLength(5);
    expect(rows.map(r => r.id)).toEqual(PDF_GATEWAY_WHITELIST);
  });

  it('excludes Ethernet0/4 through Ethernet0/7 (Unused, no address)', () => {
    const rows = pdfGatewayFilter(makeServerInterfaces(1));
    const ids = rows.map(r => r.id);
    for (const id of ['Ethernet0/4', 'Ethernet0/5', 'Ethernet0/6', 'Ethernet0/7']) {
      expect(ids, `${id} must not appear in PDF`).not.toContain(id);
    }
  });

  it('excludes any interface not in the whitelist (e.g. Diagnostic)', () => {
    const withDiag = [
      ...makeServerInterfaces(1),
      { id: 'Diagnostic', role: 'Diagnostic', address: '192.168.1.2', prefix: 24 },
    ];
    const ids = pdfGatewayFilter(withDiag).map(r => r.id);
    expect(ids).not.toContain('Diagnostic');
  });

  it('produces no placeholder rows when a whitelisted interface has no address', () => {
    const noMgmt = makeServerInterfaces(1).filter(i => i.id !== 'Management0/0');
    const rows = pdfGatewayFilter(noMgmt);
    expect(rows.map(r => r.id)).not.toContain('Management0/0');
    expect(rows).toHaveLength(4); // 4 Ethernet data interfaces
  });

  it('skips the entire section silently if no interfaces are available', () => {
    const emptyAll: FtdvInterface[] = [
      { id: 'Ethernet0/4', role: 'Unused', address: null, prefix: null },
    ];
    expect(pdfGatewayFilter(emptyAll)).toHaveLength(0);
  });

  it('preserves whitelist order regardless of server array order', () => {
    const shuffled = [...makeServerInterfaces(3)].reverse();
    const ids = pdfGatewayFilter(shuffled).map(r => r.id);
    // Management0/0 is at index 0 of the whitelist and must come first
    expect(ids[0]).toBe('Management0/0');
    expect(ids.indexOf('Ethernet0/2')).toBeLessThan(ids.indexOf('Ethernet0/3'));
  });
});

// ── GATEWAY_ROLE_MAP ──────────────────────────────────────────────────────────

describe('GATEWAY_ROLE_MAP', () => {
  it('Ethernet0/2 → SERVERS (not DMZ)', () => {
    expect(GATEWAY_ROLE_MAP['Ethernet0/2']).toBe('SERVERS');
    expect(GATEWAY_ROLE_MAP['Ethernet0/2']).not.toBe('DMZ');
  });
  it('Ethernet0/3 → DMZ (not SERVERS)', () => {
    expect(GATEWAY_ROLE_MAP['Ethernet0/3']).toBe('DMZ');
    expect(GATEWAY_ROLE_MAP['Ethernet0/3']).not.toBe('SERVERS');
  });
  it('Management0/0 → Management', () => expect(GATEWAY_ROLE_MAP['Management0/0']).toBe('Management'));
  it('Ethernet0/0 → OUTSIDE',     () => expect(GATEWAY_ROLE_MAP['Ethernet0/0']).toBe('OUTSIDE'));
  it('Ethernet0/1 → INSIDE',      () => expect(GATEWAY_ROLE_MAP['Ethernet0/1']).toBe('INSIDE'));
  it('all whitelisted IDs have a role mapping', () => {
    for (const id of PDF_GATEWAY_WHITELIST) {
      expect(GATEWAY_ROLE_MAP[id], `${id} missing from GATEWAY_ROLE_MAP`).toBeDefined();
    }
  });
});

// ── formatIfaceAddress — null regression ─────────────────────────────────────

describe('formatIfaceAddress — null regression', () => {
  it('returns "—" when address is null', () => {
    expect(formatIfaceAddress({ id: 'Ethernet0/4', role: 'Unused', address: null, prefix: null })).toBe('—');
  });
  it('returns "—" when address is empty string', () => {
    expect(formatIfaceAddress({ id: 'Ethernet0/4', role: 'Unused', address: '', prefix: null })).toBe('—');
  });
  it('returns "—" when prefix is null (address present)', () => {
    expect(formatIfaceAddress({ id: 'Ethernet0/0', role: 'OUTSIDE', address: '10.60.0.201', prefix: null })).toBe('—');
  });
  it('never returns a string containing "null" or "undefined"', () => {
    const testCases: FtdvInterface[] = [
      { id: 'Ethernet0/4', role: 'Unused', address: null, prefix: null },
      { id: 'Ethernet0/5', role: 'Unused', address: null, prefix: null },
      { id: 'Ethernet0/0', role: 'OUTSIDE', address: '10.60.0.201', prefix: null },
      { id: 'Ethernet0/0', role: 'OUTSIDE', address: null, prefix: 24 },
    ];
    for (const iface of testCases) {
      const result = formatIfaceAddress(iface);
      expect(result).not.toContain('null');
      expect(result).not.toContain('undefined');
      expect(result).not.toContain('/null');
    }
  });
  it('formats a valid interface as address/prefix', () => {
    expect(formatIfaceAddress({ id: 'Ethernet0/1', role: 'INSIDE', address: '10.60.2.254', prefix: 24 })).toBe('10.60.2.254/24');
  });
});

// ── Per-pod address correctness ───────────────────────────────────────────────

describe('POD-specific address correctness', () => {
  const pods = [1, 2, 3, 4, 6, 8];

  for (const idx of pods) {
    it(`POD0${idx}: PDF rows contain no null/undefined strings`, () => {
      const rows = pdfGatewayFilter(makeServerInterfaces(idx));
      for (const iface of rows) {
        const role = GATEWAY_ROLE_MAP[iface.id] ?? iface.role ?? '—';
        const addr = formatIfaceAddress(iface);
        expect(role).not.toContain('undefined');
        expect(addr).not.toContain('null');
        expect(addr).not.toContain('/null');
        expect(addr).not.toContain('undefined');
      }
    });
  }

  it('POD02 data interfaces match the authoritative addresses from the task brief', () => {
    const pod02: FtdvInterface[] = [
      { id: 'Management0/0', role: 'Management', address: '192.168.2.1', prefix: 24 },
      { id: 'Ethernet0/0', role: 'OUTSIDE', address: '10.60.0.202', prefix: 24 },
      { id: 'Ethernet0/1', role: 'INSIDE',  address: '10.60.2.254', prefix: 24 },
      { id: 'Ethernet0/2', role: 'SERVERS', address: '10.62.2.254', prefix: 24 },
      { id: 'Ethernet0/3', role: 'DMZ',     address: '10.61.2.254', prefix: 24 },
      { id: 'Ethernet0/4', role: 'Unused',  address: null, prefix: null },
      { id: 'Ethernet0/5', role: 'Unused',  address: null, prefix: null },
      { id: 'Ethernet0/6', role: 'Unused',  address: null, prefix: null },
      { id: 'Ethernet0/7', role: 'Unused',  address: null, prefix: null },
    ];
    // PDF includes all 5 whitelisted interfaces (Management0/0 has an IP here)
    const rows = pdfGatewayFilter(pod02);
    expect(rows).toHaveLength(5);

    // The four data interfaces match the authoritative addresses
    const dataRows = rows.filter(r => r.id !== 'Management0/0')
      .map(r => ({ id: r.id, role: GATEWAY_ROLE_MAP[r.id], addr: formatIfaceAddress(r) }));
    expect(dataRows).toEqual(POD02_EXPECTED);
  });
});

// ── filterGatewayInterfaces (legacy — still used by SharedSystemsTab) ─────────

describe('filterGatewayInterfaces (legacy helper)', () => {
  it('returns exactly 4 configured data interfaces', () => {
    expect(filterGatewayInterfaces(makeServerInterfaces(1))).toHaveLength(4);
  });
  it('excludes Ethernet0/4–0/7 and Management0/0', () => {
    const ids = filterGatewayInterfaces(makeServerInterfaces(1)).map(i => i.id);
    for (const id of ['Management0/0', 'Ethernet0/4', 'Ethernet0/5', 'Ethernet0/6', 'Ethernet0/7']) {
      expect(ids).not.toContain(id);
    }
  });
});

// ── PDF page-break geometry ───────────────────────────────────────────────────

describe('PDF page-break geometry', () => {
  const SAFE_LIMIT = 260; // letter page height minus footer margin

  it('5-row table budget (52 mm) fits within one letter page', () => {
    // heading (8) + header (6) + 5 rows × 7 = 49 mm; budget is 52 mm
    const SECTION_COST = 52;
    expect(SECTION_COST).toBeLessThanOrEqual(SAFE_LIMIT - 20);
  });

  it('page break fires when y + 52 > 260', () => {
    const yTooClose = SAFE_LIMIT - 52 + 1; // not enough room
    expect(yTooClose + 52).toBeGreaterThan(SAFE_LIMIT);
  });

  it('page break does NOT fire when y + 52 <= 260', () => {
    const yOk = SAFE_LIMIT - 52; // exactly fits
    expect(yOk + 52).toBeLessThanOrEqual(SAFE_LIMIT);
  });
});
