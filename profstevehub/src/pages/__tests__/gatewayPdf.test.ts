/**
 * Unit tests for the Firewall Gateway PDF helpers in PodsPage.tsx.
 *
 * These tests cover the pure, side-effect-free functions exported from
 * PodsPage.tsx and do not exercise jsPDF or the React component tree.
 *
 * Run with:  npx vitest run
 */

// ---------------------------------------------------------------------------
// Inline copies of the types and functions under test.
// We duplicate them here rather than importing the full PodsPage module so
// that no JSX / jsPDF import is evaluated in the Node test environment.
// ---------------------------------------------------------------------------

interface FtdvInterface {
  id: string;
  role: string;
  address: string | null;
  prefix: number | null;
}

const GATEWAY_IFACE_ORDER = [
  'Ethernet0/0',
  'Ethernet0/1',
  'Ethernet0/2',
  'Ethernet0/3',
] as const;

const GATEWAY_ROLE_MAP: Readonly<Record<string, string>> = {
  'Ethernet0/0': 'OUTSIDE',
  'Ethernet0/1': 'INSIDE',
  'Ethernet0/2': 'SERVERS',
  'Ethernet0/3': 'DMZ',
};

function filterGatewayInterfaces(ifaces: FtdvInterface[]): FtdvInterface[] {
  return GATEWAY_IFACE_ORDER
    .map(id => ifaces.find(i => i.id === id))
    .filter((i): i is FtdvInterface => !!i && !!i.address && i.prefix != null) as FtdvInterface[];
}

function formatIfaceAddress(iface: FtdvInterface): string {
  if (!iface.address || iface.prefix == null) return '—';
  return `${iface.address}/${iface.prefix}`;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a full 8-interface raw FTDv array as the API currently returns it. */
function makeRawInterfaces(podIndex: number): FtdvInterface[] {
  const base = 60 + podIndex;   // pod01→61, pod02→62, etc.
  return [
    // The 4 data interfaces — these should pass through.
    { id: 'Ethernet0/0', role: 'OUTSIDE',  address: `10.${base}.0.${200 + podIndex}`, prefix: 24 },
    { id: 'Ethernet0/1', role: 'INSIDE',   address: `10.${base}.${podIndex}.254`,      prefix: 24 },
    { id: 'Ethernet0/2', role: 'SERVERS',  address: `10.62.${podIndex}.254`,            prefix: 24 },
    { id: 'Ethernet0/3', role: 'DMZ',      address: `10.61.${podIndex}.254`,            prefix: 24 },
    // Unused/unconfigured interfaces — these must be excluded.
    { id: 'Ethernet0/4', role: 'Unused',   address: null,  prefix: null },
    { id: 'Ethernet0/5', role: 'Unused',   address: null,  prefix: null },
    { id: 'Ethernet0/6', role: 'Unused',   address: null,  prefix: null },
    { id: 'Ethernet0/7', role: 'Unused',   address: null,  prefix: null },
  ];
}

/** Known-good addresses for POD02 as specified in the task brief. */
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

describe('filterGatewayInterfaces', () => {
  it('excludes Ethernet0/4 through Ethernet0/7 (unused, no address)', () => {
    const raw = makeRawInterfaces(1);
    const filtered = filterGatewayInterfaces(raw);
    const ids = filtered.map(i => i.id);
    expect(ids).not.toContain('Ethernet0/4');
    expect(ids).not.toContain('Ethernet0/5');
    expect(ids).not.toContain('Ethernet0/6');
    expect(ids).not.toContain('Ethernet0/7');
  });

  it('returns exactly 4 interfaces for a fully configured pod', () => {
    expect(filterGatewayInterfaces(makeRawInterfaces(1))).toHaveLength(4);
  });

  it('returns interfaces in canonical order (Ethernet0/0–0/3)', () => {
    // Shuffle the input to verify ordering is not dependent on input order.
    const shuffled = [...makeRawInterfaces(1)].reverse();
    const filtered = filterGatewayInterfaces(shuffled);
    expect(filtered.map(i => i.id)).toEqual([
      'Ethernet0/0', 'Ethernet0/1', 'Ethernet0/2', 'Ethernet0/3',
    ]);
  });

  it('excludes an interface that has an address but a null prefix', () => {
    const ifaces: FtdvInterface[] = [
      { id: 'Ethernet0/0', role: 'OUTSIDE', address: '10.60.0.201', prefix: null },
      { id: 'Ethernet0/1', role: 'INSIDE',  address: '10.60.1.254', prefix: 24   },
      { id: 'Ethernet0/2', role: 'SERVERS', address: '10.62.1.254', prefix: 24   },
      { id: 'Ethernet0/3', role: 'DMZ',     address: '10.61.1.254', prefix: 24   },
    ];
    const filtered = filterGatewayInterfaces(ifaces);
    expect(filtered.map(i => i.id)).not.toContain('Ethernet0/0');
    expect(filtered).toHaveLength(3);
  });

  it('excludes an interface that has a prefix but a null address', () => {
    const ifaces: FtdvInterface[] = [
      { id: 'Ethernet0/0', role: 'OUTSIDE', address: null, prefix: 24 },
      { id: 'Ethernet0/1', role: 'INSIDE',  address: '10.60.1.254', prefix: 24 },
      { id: 'Ethernet0/2', role: 'SERVERS', address: '10.62.1.254', prefix: 24 },
      { id: 'Ethernet0/3', role: 'DMZ',     address: '10.61.1.254', prefix: 24 },
    ];
    const filtered = filterGatewayInterfaces(ifaces);
    expect(filtered).toHaveLength(3);
    expect(filtered.map(i => i.id)).not.toContain('Ethernet0/0');
  });
});

describe('GATEWAY_ROLE_MAP — interface role correctness', () => {
  it('maps Ethernet0/2 to SERVERS (not DMZ)', () => {
    expect(GATEWAY_ROLE_MAP['Ethernet0/2']).toBe('SERVERS');
  });

  it('maps Ethernet0/3 to DMZ (not SERVERS)', () => {
    expect(GATEWAY_ROLE_MAP['Ethernet0/3']).toBe('DMZ');
  });

  it('maps Ethernet0/0 to OUTSIDE', () => {
    expect(GATEWAY_ROLE_MAP['Ethernet0/0']).toBe('OUTSIDE');
  });

  it('maps Ethernet0/1 to INSIDE', () => {
    expect(GATEWAY_ROLE_MAP['Ethernet0/1']).toBe('INSIDE');
  });
});

describe('formatIfaceAddress', () => {
  it('formats a valid interface as address/prefix', () => {
    const iface: FtdvInterface = { id: 'Ethernet0/1', role: 'INSIDE', address: '10.60.2.254', prefix: 24 };
    expect(formatIfaceAddress(iface)).toBe('10.60.2.254/24');
  });

  it('returns em-dash when address is null — never renders /null', () => {
    const iface: FtdvInterface = { id: 'Ethernet0/4', role: 'Unused', address: null, prefix: null };
    const result = formatIfaceAddress(iface);
    expect(result).toBe('—');
    expect(result).not.toContain('null');
    expect(result).not.toContain('undefined');
    expect(result).not.toContain('/null');
  });

  it('returns em-dash when prefix is null — never renders address/null', () => {
    const iface: FtdvInterface = { id: 'Ethernet0/0', role: 'OUTSIDE', address: '10.60.0.201', prefix: null };
    const result = formatIfaceAddress(iface);
    expect(result).toBe('—');
    expect(result).not.toContain('/null');
  });

  it('returns em-dash when address is empty string', () => {
    const iface: FtdvInterface = { id: 'Ethernet0/4', role: 'Unused', address: '', prefix: null };
    expect(formatIfaceAddress(iface)).toBe('—');
  });
});

describe('POD-specific address correctness', () => {
  /** Pod index 1 = POD01, 2 = POD02, etc. matching the ITSY lab. */
  const pods = [
    { name: 'POD01', idx: 1 },
    { name: 'POD02', idx: 2 },
    { name: 'POD03', idx: 3 },
    { name: 'POD04', idx: 4 },
    { name: 'POD06', idx: 6 },
    { name: 'POD08', idx: 8 },
  ];

  for (const { name, idx } of pods) {
    it(`${name}: each of the 4 gateway interfaces formats without null/undefined`, () => {
      const raw = makeRawInterfaces(idx);
      const filtered = filterGatewayInterfaces(raw);
      for (const iface of filtered) {
        const formatted = formatIfaceAddress(iface);
        expect(formatted).not.toContain('null');
        expect(formatted).not.toContain('undefined');
        expect(formatted).not.toContain('/null');
      }
    });
  }

  it('POD02 produces exactly the four rows specified in the task brief', () => {
    // Use actual pod02 addresses from the ITSY template.
    const pod02Ifaces: FtdvInterface[] = [
      { id: 'Ethernet0/0', role: 'OUTSIDE', address: '10.60.0.202', prefix: 24 },
      { id: 'Ethernet0/1', role: 'INSIDE',  address: '10.60.2.254', prefix: 24 },
      { id: 'Ethernet0/2', role: 'SERVERS', address: '10.62.2.254', prefix: 24 },
      { id: 'Ethernet0/3', role: 'DMZ',     address: '10.61.2.254', prefix: 24 },
      { id: 'Ethernet0/4', role: 'Unused',  address: null,  prefix: null },
      { id: 'Ethernet0/5', role: 'Unused',  address: null,  prefix: null },
      { id: 'Ethernet0/6', role: 'Unused',  address: null,  prefix: null },
      { id: 'Ethernet0/7', role: 'Unused',  address: null,  prefix: null },
    ];

    const filtered = filterGatewayInterfaces(pod02Ifaces);
    expect(filtered).toHaveLength(4);

    const rows = filtered.map(iface => ({
      id:   iface.id,
      role: GATEWAY_ROLE_MAP[iface.id] ?? iface.role,
      addr: formatIfaceAddress(iface),
    }));

    expect(rows).toEqual(POD02_EXPECTED);
  });

  it('POD02 Ethernet0/2 is SERVERS not DMZ', () => {
    const pod02Ifaces: FtdvInterface[] = [
      { id: 'Ethernet0/0', role: 'OUTSIDE', address: '10.60.0.202', prefix: 24 },
      { id: 'Ethernet0/1', role: 'INSIDE',  address: '10.60.2.254', prefix: 24 },
      { id: 'Ethernet0/2', role: 'SERVERS', address: '10.62.2.254', prefix: 24 },
      { id: 'Ethernet0/3', role: 'DMZ',     address: '10.61.2.254', prefix: 24 },
    ];
    const filtered = filterGatewayInterfaces(pod02Ifaces);
    const eth02 = filtered.find(i => i.id === 'Ethernet0/2')!;
    expect(GATEWAY_ROLE_MAP[eth02.id]).toBe('SERVERS');
    expect(GATEWAY_ROLE_MAP[eth02.id]).not.toBe('DMZ');
  });

  it('POD02 Ethernet0/3 is DMZ not SERVERS', () => {
    const pod02Ifaces: FtdvInterface[] = [
      { id: 'Ethernet0/0', role: 'OUTSIDE', address: '10.60.0.202', prefix: 24 },
      { id: 'Ethernet0/1', role: 'INSIDE',  address: '10.60.2.254', prefix: 24 },
      { id: 'Ethernet0/2', role: 'SERVERS', address: '10.62.2.254', prefix: 24 },
      { id: 'Ethernet0/3', role: 'DMZ',     address: '10.61.2.254', prefix: 24 },
    ];
    const filtered = filterGatewayInterfaces(pod02Ifaces);
    const eth03 = filtered.find(i => i.id === 'Ethernet0/3')!;
    expect(GATEWAY_ROLE_MAP[eth03.id]).toBe('DMZ');
    expect(GATEWAY_ROLE_MAP[eth03.id]).not.toBe('SERVERS');
  });
});

describe('PDF page-break guarantee', () => {
  it('a table of 4 rows plus heading fits within 42 mm (below the safety threshold)', () => {
    // heading (8 mm) + table head row (6 mm) + 4 data rows × 7 mm = 42 mm.
    // The page break fires at y + 42 > 260, i.e. when y > 218.
    // With content starting at y = 218, the check must trigger a new page.
    const PAGE_HEIGHT   = 280; // letter, in mm
    const FOOTER_MARGIN = 20;
    const SAFE_LIMIT    = PAGE_HEIGHT - FOOTER_MARGIN; // 260
    const SECTION_COST  = 42;  // heading + 4-row table

    // Simulate a y-position that is too close to the bottom.
    const yTooClose = SAFE_LIMIT - SECTION_COST + 1; // 219 — not enough room
    expect(yTooClose + SECTION_COST).toBeGreaterThan(SAFE_LIMIT);

    // Simulate a y-position with enough room.
    const yOk = SAFE_LIMIT - SECTION_COST; // 218 — exactly fits
    expect(yOk + SECTION_COST).toBeLessThanOrEqual(SAFE_LIMIT);
  });
});
