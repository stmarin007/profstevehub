import { useEffect, useRef, useState, useCallback } from 'react';
import { useAuthStore } from '../store';
import {
  Server, Monitor, Shield, Network, Users, FileText, Copy, Check,
  Eye, EyeOff, Download, ExternalLink, ZoomIn, ZoomOut, X,
  ChevronRight, Wifi, Globe, AlertCircle, Loader2, RefreshCw, Cpu, Cloud, Save,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Credentials { username: string; password: string; }
interface Network {
  zone: string; subnet: string; gateway?: string; shared?: boolean;
  dhcp?: { start: string; end: string; router: string; dns: string[]; domain: string; };
}
interface SystemService { label: string; value: string; kind?: 'url' | 'command' | 'onion' | 'text'; note?: string; }
interface SharedSystem {
  key: string; displayName: string; type: string;
  address: string; zone: string; credentials: Credentials;
  services?: SystemService[]; description?: string;
}
interface FtdvInterface { id: string; role: string; address: string | null; prefix: number | null; }

interface GroupMember { name: string; roleKey: string; roleName: string; vmName: string; isSelf: boolean; }
interface Assignment {
  podKey: string; podName: string; podStatus: string;
  domain: string; topologyImageUrl: string | null; topologyStatus: string;
  roleKey: string; roleName: string; roleResponsibilities: string[];
  deviceKey: string; vmName: string; vmDisplayName: string;
  vmType: string; vmStatus: string;
  rdpHost: string; rdpPort: number;
  credentials: Credentials;
  group: GroupMember[];
  networks: Network[];
  sharedSystems: SharedSystem[];
  ftdvInterfaces: FtdvInterface[];
  ftdvVpn: { publicHost: string; publicPort: number } | null;
  /** Optional template notes (e.g. team collaboration rules) */
  studentNotes?: string[];
  /** Optional: username prefilled in the .rdp file */
  rdpUsername?: string;
  /** Optional per-pod cloud access (e.g. CYBR 4310 AWS). Absent → no Cloud tab. */
  cloudAccess?: CloudAccess | null;
  cloudInstance?: { publicIp: string; privateIp: string; updatedByName: string; updatedAt: string } | null;
}
interface CloudAccess {
  provider?: string;
  region?: { name?: string; code?: string };
  console?: { url?: string; username?: string; password?: string };
  subnet?: { name?: string; cidr?: string };
  instance?: { name?: string; type?: string; note?: string };
}

type Tab = 'overview' | 'my-vm' | 'my-role' | 'topology' | 'shared' | 'network' | 'group' | 'handout' | 'cloud';
const TABS: { id: Tab; label: string; icon: typeof Server }[] = [
  { id: 'overview',  label: 'Overview',        icon: Server   },
  { id: 'my-vm',     label: 'My VM',            icon: Monitor  },
  { id: 'my-role',   label: 'My Role',          icon: Shield   },
  { id: 'topology',  label: 'Topology',         icon: Network  },
  { id: 'shared',    label: 'Shared Systems',   icon: Globe    },
  { id: 'network',   label: 'Network Details',  icon: Wifi     },
  { id: 'group',     label: 'Group',            icon: Users    },
  { id: 'handout',   label: 'Handout',          icon: FileText },
];

const ROLE_COLORS: Record<string, string> = {
  'firewall-manager':           'bg-red-500/20 text-red-300 border-red-500/40',
  'windows-server-manager':     'bg-blue-500/20 text-blue-300 border-blue-500/40',
  'dmz-server-manager':         'bg-purple-500/20 text-purple-300 border-purple-500/40',
  'user-connectivity-tester-1': 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  'user-connectivity-tester-2': 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
  // ITSY 1371 OSINT roles
  'investigation-lead':   'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
  'collection-analyst':   'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  'verification-analyst': 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  'connections-analyst':  'bg-purple-500/20 text-purple-300 border-purple-500/40',
  'reporting-analyst':    'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
};

// ─── Small helpers ─────────────────────────────────────────────────────────────
function CopyBtn({ value, size = 'sm', label }: { value: string; size?: 'sm' | 'md'; label?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); } catch { return; }
    setDone(true); setTimeout(() => setDone(false), 1800);
  };
  const cls = size === 'md'
    ? 'flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs font-medium transition-colors'
    : 'p-1.5 rounded-md hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors';
  const displayLabel = label ?? (size === 'md' ? 'Copy' : undefined);
  return (
    <button
      onClick={copy}
      className={cls}
      title={`Copy ${label ?? value}`}
      aria-label={`Copy ${label ?? value}`}
    >
      {done ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
      {size === 'md' && <span>{done ? 'Copied!' : (displayLabel ?? 'Copy')}</span>}
      {/* Non-disruptive accessible live region — announces copy confirmation */}
      <span className="sr-only" aria-live="polite" aria-atomic="true">{done ? 'Copied' : ''}</span>
    </button>
  );
}

function CredentialRow({ label, value, masked = false }: { label: string; value: string; masked?: boolean }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="flex items-center justify-between gap-2 py-2 border-b border-slate-700/50 last:border-0">
      <span className="text-xs text-slate-400 min-w-[80px]">{label}</span>
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <code className="text-sm text-slate-200 font-mono truncate">
          {masked && !revealed ? '••••••••••••' : value}
        </code>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {masked && (
          <button onClick={() => setRevealed(r => !r)}
            className="p-1.5 rounded-md hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors"
            title={revealed ? 'Hide' : 'Show'}>
            {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        )}
        <CopyBtn value={value} />
      </div>
    </div>
  );
}

function SectionCard({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5 ${className}`}>
      <h3 className="text-sm font-semibold text-slate-300 mb-4">{title}</h3>
      {children}
    </div>
  );
}

// ─── Topology Viewer helpers ──────────────────────────────────────────────────
/** Pure function — computes clamped ViewState so the image can't escape the viewport. */
function clampViewState(
  scale: number, x: number, y: number,
  container: HTMLDivElement | null,
  nat: { w: number; h: number },
): { scale: number; x: number; y: number } {
  if (!nat.w || !container) return { scale, x, y };
  const hw = Math.max((nat.w * scale) / 2, container.clientWidth / 2);
  const hh = Math.max((nat.h * scale) / 2, container.clientHeight / 2);
  return { scale, x: Math.max(-hw, Math.min(hw, x)), y: Math.max(-hh, Math.min(hh, y)) };
}

// ─── Topology Fullscreen Viewer ───────────────────────────────────────────────
function TopologyViewer({
  url, podName, courseCode, onClose,
}: {
  url: string; podName: string; courseCode: string; onClose: () => void;
}) {
  // ── State ──────────────────────────────────────────────────────────────────
  const [view, setView] = useState({ scale: 0.01, x: 0, y: 0 });
  const [imgLoaded, setImgLoaded] = useState(false);
  const [isManualZoom, setIsManualZoom] = useState(false);
  const [shareMsg, setShareMsg] = useState<string | null>(null);

  // ── Refs ───────────────────────────────────────────────────────────────────
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef       = useRef<HTMLImageElement>(null);
  const closeRef     = useRef<HTMLButtonElement>(null);
  const natRef       = useRef({ w: 0, h: 0 });   // image natural dimensions
  const fitRef       = useRef(1);                  // current fit scale
  const dragRef      = useRef({ active: false, startX: 0, startY: 0, startOX: 0, startOY: 0 });
  const pinchRef     = useRef<{ dist: number; cx: number; cy: number } | null>(null);
  const lastTapRef   = useRef(0);

  // ── Body scroll lock ───────────────────────────────────────────────────────
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  // ── Escape key + focus on mount ────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  // ── Fit-to-screen calculation ──────────────────────────────────────────────
  const computeFit = useCallback((): number => {
    const c = containerRef.current;
    const n = natRef.current;
    if (!c || !n.w) return 1;
    const pad = 40;
    const s = Math.min((c.clientWidth - pad) / n.w, (c.clientHeight - pad) / n.h);
    fitRef.current = s;
    return s;
  }, []);

  const goFit = useCallback(() => {
    const s = computeFit();
    setView({ scale: s, x: 0, y: 0 });
    setIsManualZoom(false);
  }, [computeFit]);

  const go100 = useCallback(() => {
    setView({ scale: 1, x: 0, y: 0 });
    setIsManualZoom(true);
  }, []);

  // ── Image load ─────────────────────────────────────────────────────────────
  const onImageLoad = useCallback(() => {
    if (!imgRef.current) return;
    natRef.current = { w: imgRef.current.naturalWidth, h: imgRef.current.naturalHeight };
    setImgLoaded(true);
    const s = computeFit();
    setView({ scale: s, x: 0, y: 0 });
  }, [computeFit]);

  // ── ResizeObserver: refit on device rotation / resize ─────────────────────
  useEffect(() => {
    const c = containerRef.current;
    if (!c) return;
    const ro = new ResizeObserver(() => {
      const s = computeFit();
      if (!isManualZoom) setView({ scale: s, x: 0, y: 0 });
    });
    ro.observe(c);
    return () => ro.disconnect();
  }, [isManualZoom, computeFit]);

  // ── Zoom at a viewport point ───────────────────────────────────────────────
  const zoomAt = useCallback((factor: number, clientX: number, clientY: number) => {
    const c = containerRef.current;
    if (!c) return;
    const r = c.getBoundingClientRect();
    const px = clientX - r.left - r.width / 2;
    const py = clientY - r.top  - r.height / 2;
    setView(prev => {
      const newScale = Math.max(0.05, Math.min(8, prev.scale * factor));
      const newX = px - (px - prev.x) * newScale / prev.scale;
      const newY = py - (py - prev.y) * newScale / prev.scale;
      return clampViewState(newScale, newX, newY, containerRef.current, natRef.current);
    });
    setIsManualZoom(true);
  }, []);

  const zoomCenter = useCallback((factor: number) => {
    const c = containerRef.current;
    if (!c) return;
    const r = c.getBoundingClientRect();
    zoomAt(factor, r.left + r.width / 2, r.top + r.height / 2);
  }, [zoomAt]);

  // ── Wheel zoom ─────────────────────────────────────────────────────────────
  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    zoomAt(factor, e.clientX, e.clientY);
  }, [zoomAt]);

  // ── Pointer drag (mouse only — touch handled separately) ───────────────────
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    dragRef.current = { active: true, startX: e.clientX, startY: e.clientY, startOX: view.x, startOY: view.y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch' || !dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setView(prev => clampViewState(prev.scale, dragRef.current.startOX + dx, dragRef.current.startOY + dy, containerRef.current, natRef.current));
  };
  const onPointerUp = () => { dragRef.current.active = false; };

  // ── Touch events: pan, pinch, double-tap ──────────────────────────────────
  const onTouchStart = (e: React.TouchEvent) => {
    e.preventDefault();
    if (e.touches.length === 1) {
      const now = Date.now();
      const t = e.touches[0];
      if (now - lastTapRef.current < 280) {
        // Double-tap: toggle fit ↔ 100%
        lastTapRef.current = 0;
        if (isManualZoom) goFit(); else go100();
        return;
      }
      lastTapRef.current = now;
      dragRef.current = { active: true, startX: t.clientX, startY: t.clientY, startOX: view.x, startOY: view.y };
      pinchRef.current = null;
    } else if (e.touches.length === 2) {
      dragRef.current.active = false;
      const t0 = e.touches[0], t1 = e.touches[1];
      pinchRef.current = {
        dist: Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY),
        cx: (t0.clientX + t1.clientX) / 2,
        cy: (t0.clientY + t1.clientY) / 2,
      };
    }
  };
  const onTouchMove = (e: React.TouchEvent) => {
    e.preventDefault();
    if (e.touches.length === 1 && dragRef.current.active) {
      const t = e.touches[0];
      const dx = t.clientX - dragRef.current.startX;
      const dy = t.clientY - dragRef.current.startY;
      setView(prev => clampViewState(prev.scale, dragRef.current.startOX + dx, dragRef.current.startOY + dy, containerRef.current, natRef.current));
    } else if (e.touches.length === 2 && pinchRef.current) {
      const t0 = e.touches[0], t1 = e.touches[1];
      const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
      const cx = (t0.clientX + t1.clientX) / 2;
      const cy = (t0.clientY + t1.clientY) / 2;
      if (pinchRef.current.dist > 0) {
        zoomAt(dist / pinchRef.current.dist, cx, cy);
      }
      pinchRef.current = { dist, cx, cy };
    }
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) pinchRef.current = null;
    if (e.touches.length === 0) dragRef.current.active = false;
  };

  // ── Save / share topology ──────────────────────────────────────────────────
  const saveFilename = `${courseCode}-${podName}-Topology.png`;
  const saveTopology = useCallback(async () => {
    try {
      const res  = await fetch(url);
      const blob = await res.blob();
      const file = new File([blob], saveFilename, { type: blob.type || 'image/png' });

      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: `${podName} — Network Topology` });
          return; // success or user dismissed
        } catch (shareErr) {
          if ((shareErr as Error).name === 'AbortError') return; // user cancelled — not an error
          // Fall through to direct download
        }
      }
      // Desktop fallback: trigger a download link
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl; a.download = saveFilename;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(objUrl), 10_000);
    } catch {
      setShareMsg('Could not save the image. Try long-pressing it in your browser to save manually.');
      setTimeout(() => setShareMsg(null), 6000);
    }
  }, [url, saveFilename, podName]);

  // ── Derived flags ──────────────────────────────────────────────────────────
  const isFitted  = !isManualZoom;
  const isAt100   = isManualZoom && Math.abs(view.scale - 1) < 0.01;
  const btnBase   = 'p-1.5 rounded hover:bg-slate-700 text-slate-400 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400';
  const textBtnBase = 'px-2 py-1 rounded text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={`${podName} network topology — fullscreen viewer`}
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {/* ── Toolbar ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-1 px-3 py-2 bg-slate-900/90 border-b border-slate-700/50 shrink-0 flex-wrap gap-y-1.5">
        <span className="text-sm font-medium text-slate-200 mr-2 truncate min-w-0 max-w-[40%]">
          {podName} — Network Topology
        </span>
        <div className="flex items-center gap-1 ml-auto shrink-0 flex-wrap">
          {/* Fit */}
          <button
            onClick={goFit}
            title="Fit to screen"
            aria-label="Fit to screen"
            aria-pressed={isFitted}
            className={`${textBtnBase} ${isFitted ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`}
          >Fit</button>
          {/* 100% */}
          <button
            onClick={go100}
            title="Actual size (100% — native pixels)"
            aria-label="Actual size (100%)"
            aria-pressed={isAt100}
            className={`${textBtnBase} ${isAt100 ? 'bg-slate-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`}
          >100%</button>
          <div className="w-px h-4 bg-slate-700 mx-0.5 hidden sm:block" aria-hidden />
          {/* Zoom out */}
          <button onClick={() => zoomCenter(1 / 1.25)} className={btnBase} aria-label="Zoom out" title="Zoom out">
            <ZoomOut className="w-4 h-4" />
          </button>
          {/* Zoom in */}
          <button onClick={() => zoomCenter(1.25)} className={btnBase} aria-label="Zoom in" title="Zoom in">
            <ZoomIn className="w-4 h-4" />
          </button>
          {/* Reset */}
          <button onClick={goFit} className={`${textBtnBase} text-slate-400 hover:bg-slate-700`} aria-label="Reset to fit" title="Reset to fit">
            Reset
          </button>
          <div className="w-px h-4 bg-slate-700 mx-0.5 hidden sm:block" aria-hidden />
          {/* Save */}
          <button onClick={saveTopology} className={btnBase} aria-label="Save topology image" title="Save topology image">
            <Download className="w-4 h-4" />
          </button>
          {/* Close */}
          <button
            ref={closeRef}
            onClick={onClose}
            className={`${btnBase} hover:bg-red-600/70 hover:text-white ml-1`}
            aria-label="Close viewer (Escape)"
            title="Close (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ── Image canvas ────────────────────────────────────────────────────── */}
      <div
        ref={containerRef}
        className="flex-1 overflow-hidden relative select-none"
        style={{ cursor: dragRef.current.active ? 'grabbing' : 'grab', touchAction: 'none' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        onWheel={onWheel}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        {!imgLoaded && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="w-8 h-8 text-slate-400 animate-spin" />
          </div>
        )}
        {/* Image positioned from center so (x,y)=(0,0) is perfectly centred */}
        <img
          ref={imgRef}
          src={url}
          alt={`${podName} network topology diagram`}
          onLoad={onImageLoad}
          draggable={false}
          style={{
            position: 'absolute',
            left: '50%',
            top:  '50%',
            // translate moves the center, then scale is applied from center
            transform: `translate(calc(-50% + ${view.x}px), calc(-50% + ${view.y}px)) scale(${view.scale})`,
            transformOrigin: 'center',
            backgroundColor: 'white',
            padding: '8px',
            borderRadius: '8px',
            maxWidth: 'none',
            opacity: imgLoaded ? 1 : 0,
            userSelect: 'none',
            WebkitUserSelect: 'none',
          }}
        />
      </div>

      {/* ── Share feedback ───────────────────────────────────────────────────── */}
      {shareMsg && (
        <div className="text-center text-xs text-yellow-300 px-4 py-2 shrink-0 bg-slate-900/60">
          {shareMsg}
        </div>
      )}

      {/* ── Hint bar ──────────────────────────────────────────────────────── */}
      <div className="text-center text-xs text-slate-500 py-1.5 shrink-0 px-4">
        Scroll/pinch to zoom · Drag to pan · Double-tap to toggle fit · Esc to close
      </div>
    </div>
  );
}

// ─── Gateway helpers (exported for unit testing) ──────────────────────────────
/**
 * All 8 Ethernet interfaces in the FTDv, in display order.
 * Management0/0 and Diagnostic are filtered server-side and never reach the client.
 */
export const GATEWAY_IFACE_ORDER = [
  'Ethernet0/0', 'Ethernet0/1', 'Ethernet0/2', 'Ethernet0/3',
  'Ethernet0/4', 'Ethernet0/5', 'Ethernet0/6', 'Ethernet0/7',
] as const;

/** Authoritative interface → zone mapping. Never reverse SERVERS and DMZ. */
export const GATEWAY_ROLE_MAP: Readonly<Record<string, string>> = {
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

/**
 * Filter an arbitrary ftdvInterfaces array down to the four configured data
 * interfaces (Ethernet0/0–0/3) that have a valid IP address and prefix.
 * Returns them in canonical order.
 * (The PDF renders all interfaces; this helper is preserved for unit tests.)
 */
export function filterGatewayInterfaces(ifaces: FtdvInterface[]): FtdvInterface[] {
  return ['Ethernet0/0', 'Ethernet0/1', 'Ethernet0/2', 'Ethernet0/3']
    .map(id => ifaces.find(i => i.id === id))
    .filter((i): i is FtdvInterface => !!i && !!i.address && i.prefix != null) as FtdvInterface[];
}

/**
 * Format an interface address as "x.x.x.x/nn".
 * Returns an em-dash if either value is absent — NEVER "null", "/null", or "undefined".
 */
export function formatIfaceAddress(iface: FtdvInterface): string {
  if (!iface.address || iface.prefix == null) return '—';
  return `${iface.address}/${iface.prefix}`;
}

// ─── PDF Generation ───────────────────────────────────────────────────────────
function generateHandoutPdf(a: Assignment, courseCode: string, courseTitle: string, studentName: string) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const margin = 20;
  const W = doc.internal.pageSize.getWidth() - margin * 2;
  let y = margin;

  const h1 = (text: string) => { doc.setFontSize(16); doc.setFont('helvetica', 'bold'); doc.text(text, margin, y); y += 8; };
  const h2 = (text: string) => { doc.setFontSize(12); doc.setFont('helvetica', 'bold'); doc.text(text, margin, y); y += 6; };
  const body = (text: string, indent = 0) => { doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.text(text, margin + indent, y); y += 5; };
  const gap = (n = 4) => { y += n; };
  const checkPage = () => { if (y > 260) { doc.addPage(); y = margin; } };

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18); doc.setFont('helvetica', 'bold');
  doc.text('ProfSteve Hub — Lab Access Handout', margin, 12);
  doc.setFontSize(10); doc.setFont('helvetica', 'normal');
  doc.text(`${courseCode} · ${courseTitle}`, margin, 21);
  doc.setTextColor(0, 0, 0);
  y = 38;

  h1('Student Information');
  body(`Name: ${studentName}`);
  body(`Course: ${courseCode} — ${courseTitle}`);
  body(a.domain ? `Pod: ${a.podName}   Domain: ${a.domain}` : `Pod: ${a.podName}`);
  body(`Role: ${a.roleName}`);
  body(`Assigned VM: ${a.vmDisplayName}`);
  gap();

  checkPage(); h1('RDP Access');
  body(`Public Address: ${a.rdpHost}:${a.rdpPort}`);
  body(`Full RDP: ${a.rdpHost}:${a.rdpPort}`);
  gap(2);
  h2('Jump VM Credentials');
  body(`Username: ${a.credentials.username}`);
  body(`Password: ${a.credentials.password}`);
  gap();

  checkPage(); h1('Role Responsibilities');
  body(a.roleName); gap(1);
  a.roleResponsibilities.forEach((r, i) => { body(`${i + 1}. ${r}`, 3); });
  gap();

  checkPage(); h1('Shared Systems');
  a.sharedSystems.forEach(sys => {
    checkPage();
    h2(sys.displayName);
    body(sys.zone ? `Zone: ${sys.zone}   IP: ${sys.address}` : `IP: ${sys.address}`);
    if (sys.credentials) body(`Username: ${sys.credentials.username}   Password: ${sys.credentials.password}`);
    (sys.services ?? []).forEach(svc => {
      const line = `${svc.label}: ${svc.value || 'Pending'}`;
      (doc.splitTextToSize(line, W - 3) as string[]).forEach(l => { checkPage(); body(l, 3); });
    });
    gap(2);
  });

  checkPage(); h1('Network Details');
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    ...(a.networks.some(n => !n.shared && n.dhcp)
      ? {
          head: [['Zone', 'Subnet', 'Gateway', 'DHCP Range', 'DNS / Domain']],
          body: a.networks
            .filter(n => !n.shared)
            .map(n => [
              n.zone,
              n.subnet,
              n.gateway ?? '—',
              n.dhcp ? `${n.dhcp.start} – ${n.dhcp.end}` : '—',
              n.dhcp ? `${n.dhcp.dns[0] ?? '—'} / ${n.dhcp.domain}` : '—',
            ]),
        }
      : {
          head: [['Network', 'Subnet', 'Gateway']],
          body: a.networks.filter(n => !n.shared).map(n => [n.zone, n.subnet, n.gateway ?? '—']),
        }),
    styles: { fontSize: 9, cellPadding: 2 },
    headStyles: { fillColor: [30, 58, 138], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });
  y = (doc as any).lastAutoTable.finalY + 6;

  // ── Firewall Gateways ────────────────────────────────────────────────────────
  // Authoritative whitelist — only these five interfaces appear in the student PDF.
  // Any interface not listed here, or any listed interface that lacks a configured
  // address, is silently excluded (no placeholder rows, dashes, or /null values).
  const PDF_GATEWAY_WHITELIST = [
    'Management0/0',  // Management
    'Ethernet0/0',    // OUTSIDE
    'Ethernet0/1',    // INSIDE
    'Ethernet0/2',    // SERVERS
    'Ethernet0/3',    // DMZ
  ];
  const pdfGatewayIfaces = PDF_GATEWAY_WHITELIST
    .map(id => a.ftdvInterfaces.find(i => i.id === id))
    .filter((i): i is FtdvInterface => !!i && !!i.address && i.prefix != null);

  if (pdfGatewayIfaces.length > 0) {
    // heading (8) + header row (6) + up to 5 rows × 7 = 49 mm → budget 52 mm.
    if (y + 52 > 260) { doc.addPage(); y = margin; }
    h1('Firewall Gateways (Student Interfaces)');
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Interface', 'Role', 'IP Address']],
      body: pdfGatewayIfaces.map(iface => [
        iface.id,
        GATEWAY_ROLE_MAP[iface.id] ?? iface.role ?? '—',
        formatIfaceAddress(iface),
      ]),
      styles: { fontSize: 9, cellPadding: 2 },
      headStyles: { fillColor: [30, 58, 138], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      rowPageBreak: 'avoid',
      showHead: 'firstPage',
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  }


  checkPage(); h1('Group Roster');
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Name', 'Role', 'Assigned VM']],
    body: a.group.map(m => [m.name + (m.isSelf ? ' (you)' : ''), m.roleName, m.vmName]),
    styles: { fontSize: 9, cellPadding: 2 },
    headStyles: { fillColor: [30, 58, 138], textColor: 255 },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  checkPage();
  doc.setFontSize(8); doc.setFont('helvetica', 'italic');
  doc.setTextColor(100, 100, 100);
  const boundary = `Lab Boundary: You are authorized to use only the devices assigned to ${a.podName}. Do not access other pods, physical infrastructure, or systems outside your assignment. Unauthorized access is a violation of course policy and applicable law.`;
  const lines = doc.splitTextToSize(boundary, W) as string[];
  doc.text(lines, margin, y);
  y += lines.length * 4 + 4;

  const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  doc.text(`Generated: ${dateStr}   ·   ProfSteve Hub`, margin, y);

  doc.save(`${a.podName}-${a.vmName}-Handout.pdf`);
}

// ─── Tab Components ───────────────────────────────────────────────────────────
function OverviewTab({ a, courseCode, courseId }: { a: Assignment; courseCode: string; courseId: string }) {
  const rdpAddr = `${a.rdpHost}:${a.rdpPort}`;
  const roleCls = ROLE_COLORS[a.roleKey] ?? 'bg-slate-500/20 text-slate-300 border-slate-500/40';

  return (
    <div className="space-y-5">
      {/* Hero card */}
      <div className="bg-gradient-to-br from-blue-600/20 to-indigo-600/10 border border-blue-500/30 rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-2xl font-bold text-white">{a.podName}</span>
              <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${a.podStatus === 'active' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-amber-500/20 text-amber-300 border-amber-500/40'}`}>
                {a.podStatus}
              </span>
            </div>
            <p className="text-sm text-slate-400">{courseCode}{a.domain ? ` · ${a.domain}` : ''}</p>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${roleCls}`}>
            {a.roleName}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-slate-900/50 rounded-xl p-3">
            <p className="text-xs text-slate-500 mb-0.5">Assigned VM</p>
            <p className="text-sm font-semibold text-slate-200">{a.vmName}</p>
            <p className="text-xs text-slate-400">{a.vmDisplayName}</p>
          </div>
          <div className="bg-slate-900/50 rounded-xl p-3 col-span-1 sm:col-span-2">
            <p className="text-xs text-slate-500 mb-0.5">RDP Address</p>
            <div className="flex items-center gap-2">
              <code className="text-sm font-mono font-semibold text-cyan-300">{rdpAddr}</code>
              <CopyBtn value={rdpAddr} />
            </div>
          </div>
        </div>
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <a href={`/api/student/lab-rdp?courseId=${courseId}`}
          download={`${a.podName}-${a.vmName}.rdp`}
          className="flex items-center gap-2 justify-center px-4 py-3 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-300 hover:bg-blue-600/30 transition-colors text-sm font-medium">
          <Download className="w-4 h-4" />Download .rdp File
        </a>
        <button onClick={() => navigator.clipboard.writeText(rdpAddr)}
          className="flex items-center gap-2 justify-center px-4 py-3 rounded-xl bg-slate-700/50 border border-slate-600/50 text-slate-300 hover:bg-slate-700 transition-colors text-sm font-medium">
          <Copy className="w-4 h-4" />Copy Address
        </button>
        <div className="flex items-center gap-2 justify-center px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700/50 text-slate-400 text-sm">
          <ExternalLink className="w-4 h-4" />Open RDP via download
        </div>
      </div>

      {/* Group preview */}
      {a.group.length > 0 && (
        <SectionCard title={`Your Group — ${a.podName}`}>
          <div className="flex flex-wrap gap-2">
            {a.group.map((m, i) => (
              <div key={i} className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs ${m.isSelf ? 'bg-blue-500/20 border-blue-500/30 text-blue-200' : 'bg-slate-700/50 border-slate-600/50 text-slate-300'}`}>
                <span className="font-medium">{m.name}</span>
                <ChevronRight className="w-3 h-3 opacity-40" />
                <span className="text-slate-400">{m.vmName}</span>
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}

function MyVmTab({ a }: { a: Assignment }) {
  const rdpAddr = `${a.rdpHost}:${a.rdpPort}`;
  const rdpContent = `full address:s:${a.rdpHost}:${a.rdpPort}\n${a.rdpUsername ? `username:s:${a.rdpUsername}\n` : ''}prompt for credentials:i:1\n`;

  const handleRdpDownload = () => {
    const blob = new Blob([rdpContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = `${a.podName}-${a.vmName}.rdp`;
    link.click(); URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <SectionCard title="VM Details">
        <div className="space-y-1">
          <div className="flex justify-between py-2 border-b border-slate-700/50">
            <span className="text-xs text-slate-400">Name</span>
            <code className="text-sm text-slate-200">{a.vmName}</code>
          </div>
          <div className="flex justify-between py-2 border-b border-slate-700/50">
            <span className="text-xs text-slate-400">Display Name</span>
            <span className="text-sm text-slate-200">{a.vmDisplayName}</span>
          </div>
          <div className="flex justify-between py-2">
            <span className="text-xs text-slate-400">Status</span>
            <span className={`text-xs px-2 py-0.5 rounded-full ${a.vmStatus === 'active' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>{a.vmStatus}</span>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="RDP Connection">
        <div className="space-y-3">
          <div className="flex items-center gap-3 p-3 bg-slate-900/50 rounded-xl">
            <code className="text-base font-mono font-semibold text-cyan-300 flex-1">{rdpAddr}</code>
            <CopyBtn value={rdpAddr} size="md" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button onClick={handleRdpDownload}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-300 hover:bg-blue-600/30 transition-colors text-sm font-medium">
              <Download className="w-4 h-4" />Download .rdp File
            </button>
            <div className="flex items-start gap-2 p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl">
              <AlertCircle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
              <p className="text-xs text-amber-300">On Windows: download the .rdp file, then open it. Browsers cannot launch Remote Desktop directly.</p>
            </div>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Jump VM Credentials">
        <CredentialRow label="Username" value={a.credentials.username} />
        <CredentialRow label="Password" value={a.credentials.password} masked />
        <p className="text-xs text-slate-500 mt-3">These credentials are for your assigned jump VM only. Do not share them outside your group.</p>
      </SectionCard>
    </div>
  );
}

// ─── FTDv Setup (Firewall Manager only) ───────────────────────────────────────
// Canonical role key: 'firewall-manager' (display name: 'Firewall Manager').
// Authoritative interface mapping — must match IFACE_ROLE_MAP in student-ftdv-setup.ts.
const FTDV_IFACE_CONFIG = [
  { id: 'Ethernet0/0', name: 'OUTSIDE', action: 'Configure as static OUTSIDE interface' },
  { id: 'Ethernet0/1', name: 'INSIDE',  action: 'Configure as static INSIDE interface'  },
  { id: 'Ethernet0/2', name: 'SERVERS', action: 'Configure as static SERVERS interface' }, // always SERVERS
  { id: 'Ethernet0/3', name: 'DMZ',     action: 'Configure as static DMZ interface'     }, // always DMZ
] as const;

const SUBNET_MASK = '255.255.255.0';

interface FtdvSetupData {
  podName: string;
  podKey: string;
  managementIp: string;
  fdmUrl: string;
  fdmCredentials: { username: string; password: string };
  activeInterfaces: { id: string; role: string; address: string; prefix: number; subnetMask: string }[];
}

function FtdvSetupTab({ a, courseId }: { a: Assignment; courseId: string }) {
  const [ftdvData, setFtdvData] = useState<FtdvSetupData | null>(null);
  const [ftdvLoading, setFtdvLoading] = useState(true);
  const [ftdvError, setFtdvError] = useState<string | null>(null);

  useEffect(() => {
    setFtdvLoading(true);
    fetch(`/api/student/ftdv-setup?courseId=${courseId}`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : r.json().then((d: any) => Promise.reject(d.error ?? r.status)))
      .then((d: FtdvSetupData) => { setFtdvData(d); setFtdvLoading(false); })
      .catch((err: any) => {
        setFtdvError(typeof err === 'string' ? err : 'Failed to load FTDv setup data.');
        setFtdvLoading(false);
      });
  }, [courseId]);

  // Build interface rows from the protected endpoint's activeInterfaces,
  // ordered by FTDV_IFACE_CONFIG for stable display.
  const ifaceRows = FTDV_IFACE_CONFIG
    .map(cfg => {
      const live = ftdvData?.activeInterfaces.find(i => i.id === cfg.id);
      if (!live) return null;
      return { ...cfg, address: live.address };
    })
    .filter(Boolean) as { id: string; name: string; action: string; address: string }[];

  const copyAllText = ifaceRows
    .map(i => `${i.id} | ${i.name} | ${i.address} | ${SUBNET_MASK} | Static`)
    .join('\n');

  if (ftdvLoading) {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-center py-16 gap-2 text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
          <span>Loading FTDv setup…</span>
        </div>
      </div>
    );
  }

  // VPN card renders independently — does not depend on ftdv-setup fetch
  const vpnCard = a.ftdvVpn ? (
    <SectionCard title="VPN Configuration">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-xs font-medium text-indigo-300 bg-indigo-500/15 border border-indigo-500/30 rounded px-2 py-0.5">TLS/SSL</span>
        <span className="text-xs text-slate-500">Per-pod port — unique to {a.podName}</span>
      </div>
      <div role="list" aria-label="VPN connection details">
        <CredentialRow label="Public Host" value={a.ftdvVpn.publicHost} />
        <div className="flex items-center justify-between py-2 border-b border-slate-700/50 last:border-0">
          <span className="text-xs text-slate-400">VPN Port</span>
          <div className="flex items-center gap-2">
            <code className="text-xl font-mono font-bold text-cyan-300">{a.ftdvVpn.publicPort}</code>
            <CopyBtn value={String(a.ftdvVpn.publicPort)} label="Copy VPN port" />
          </div>
        </div>
      </div>
      <div className="mt-3 p-3 bg-indigo-500/10 border border-indigo-500/20 rounded-lg" role="note">
        <p className="text-xs text-indigo-200 leading-relaxed">
          This port is unique to {a.podName}. Configure NAT on the FTDv to forward external port <strong>{a.ftdvVpn.publicPort}</strong> to the inside VPN gateway.
        </p>
      </div>
      <div className="mt-3 pt-3 border-t border-slate-700/50">
        <CopyBtn size="md" value={`VPN: ${a.ftdvVpn.publicHost}:${a.ftdvVpn.publicPort} (TLS/SSL)`} label="Copy VPN Details" />
      </div>
    </SectionCard>
  ) : null;

  if (ftdvError || !ftdvData) {
    return (
      <div className="space-y-5">
        {vpnCard}
        <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-red-300 text-sm" role="alert">
          {ftdvError ?? 'Unable to load FTDv setup data.'}
        </div>
      </div>
    );
  }

  const { managementIp, fdmUrl, fdmCredentials } = ftdvData;

  return (
    <div className="space-y-5" role="region" aria-label="FTDv Setup">

      {/* Role context banner */}
      <div className="flex items-start gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/30">
        <Cpu className="w-5 h-5 text-red-400 mt-0.5 shrink-0" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-red-300">Firewall Manager — FTDv Setup</p>
          <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
            This section is only visible to the Firewall Manager. Use the information below to open Cisco FDM and configure the assigned pod's FTDv interfaces.
          </p>
        </div>
      </div>

      {/* ── FDM Access Card ── */}
      <SectionCard title="FDM Access">
        <div role="list" aria-label="FDM access details">
          <CredentialRow label="Pod"      value={a.podName} />
          <CredentialRow label="Device"   value={`${a.podName} FTDv`} />
          <CredentialRow label="Mgmt IP"  value={managementIp} />
          <CredentialRow label="FDM URL"  value={fdmUrl} />
          <CredentialRow label="Username" value={fdmCredentials.username} />
          <CredentialRow label="Password" value={fdmCredentials.password} masked />
        </div>

        {/* Open FDM button */}
        <div className="mt-4 pt-4 border-t border-slate-700/50 flex flex-col sm:flex-row gap-2 flex-wrap">
          <a
            href={fdmUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors min-h-[40px]"
            aria-label={`Open FDM for ${a.podName} in a new tab`}
          >
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
            Open FDM
          </a>
        </div>

        {/* Certificate warning note */}
        <div className="mt-3 p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg" role="note">
          <p className="text-xs text-amber-200 leading-relaxed">
            <strong>Note:</strong> The FTDv management interface is already configured. Open FDM using the management address above. Because this is a lab appliance, the browser may display a certificate warning before opening FDM.
          </p>
        </div>
      </SectionCard>

      {vpnCard}

      {/* ── Interface Configuration Table ── */}
      <SectionCard title="FTDv Interface Configuration">

        {/* Desktop table — hidden on mobile */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-xs" aria-label="FTDv interface configuration">
            <thead>
              <tr className="text-left text-slate-400 border-b border-slate-700/50">
                <th className="pb-2 pr-3 font-medium" scope="col">Interface ID</th>
                <th className="pb-2 pr-3 font-medium" scope="col">Name</th>
                <th className="pb-2 pr-3 font-medium" scope="col">IPv4 Address</th>
                <th className="pb-2 pr-3 font-medium" scope="col">Subnet Mask</th>
                <th className="pb-2 pr-3 font-medium" scope="col">Addressing</th>
                <th className="pb-2 font-medium"       scope="col">Student Action</th>
              </tr>
            </thead>
            <tbody>
              {ifaceRows.map(iface => (
                <tr key={iface.id} className="border-b border-slate-700/30 last:border-0">
                  <td className="py-2.5 pr-3">
                    <code className="text-slate-200 text-[11px]">{iface.id}</code>
                  </td>
                  <td className="py-2.5 pr-3">
                    <span className="font-semibold text-slate-200">{iface.name}</span>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-1">
                      <code className="text-slate-200">{iface.address}</code>
                      <CopyBtn value={iface.address} label={`IPv4 address for ${iface.name}`} />
                    </div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-1">
                      <code className="text-slate-300">{SUBNET_MASK}</code>
                      <CopyBtn value={SUBNET_MASK} label={`Subnet mask for ${iface.name}`} />
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-300">Static</td>
                  <td className="py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400">{iface.action}</span>
                      <CopyBtn
                        value={`${iface.id} | ${iface.name} | ${iface.address} | ${SUBNET_MASK} | Static`}
                        label={`Copy row for ${iface.name}`}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile cards — shown below sm breakpoint */}
        <div className="sm:hidden space-y-3" aria-label="FTDv interface configuration">
          {ifaceRows.map(iface => (
            <div key={iface.id} className="bg-slate-700/30 rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <code className="text-slate-200 text-sm font-medium">{iface.id}</code>
                <span className="text-xs font-semibold text-blue-300 bg-blue-500/15 border border-blue-500/20 px-2 py-0.5 rounded">
                  {iface.name}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div>
                  <p className="text-slate-400 mb-0.5">IPv4 Address</p>
                  <div className="flex items-center gap-1">
                    <code className="text-slate-200">{iface.address}</code>
                    <CopyBtn value={iface.address} label={`IPv4 for ${iface.name}`} />
                  </div>
                </div>
                <div>
                  <p className="text-slate-400 mb-0.5">Subnet Mask</p>
                  <div className="flex items-center gap-1">
                    <code className="text-slate-300">{SUBNET_MASK}</code>
                    <CopyBtn value={SUBNET_MASK} label={`Subnet mask for ${iface.name}`} />
                  </div>
                </div>
                <div className="col-span-2">
                  <p className="text-slate-400 mb-0.5">Addressing</p>
                  <p className="text-slate-300">Static</p>
                </div>
                <div className="col-span-2">
                  <p className="text-slate-400 mb-0.5">Student Action</p>
                  <p className="text-slate-300 leading-snug">{iface.action}</p>
                </div>
              </div>
              <CopyBtn
                size="md"
                value={`${iface.id} | ${iface.name} | ${iface.address} | ${SUBNET_MASK} | Static`}
                label={`Copy row — ${iface.name}`}
              />
            </div>
          ))}
        </div>

        {/* Copy All Interface Settings */}
        <div className="mt-4 pt-3 border-t border-slate-700/50">
          <CopyBtn size="md" value={copyAllText} label="Copy All Interface Settings" />
        </div>
      </SectionCard>

      {/* ── Configuration Steps ── */}
      <SectionCard title="Configuration Steps">
        <ol className="space-y-2.5" aria-label="FTDv configuration steps">
          {[
            'Open FDM using the management URL above.',
            'Sign in using the provided FTDv administrator credentials.',
            'Configure only the four listed active interfaces.',
            <>Verify that <strong className="text-slate-200">Ethernet0/2 is SERVERS</strong> and <strong className="text-slate-200">Ethernet0/3 is DMZ</strong>. Do not swap them.</>,
            'Save changes carefully and coordinate deployment with your group.',
            'Do not modify the preconfigured management interface.',
            'Do not configure unused interfaces (Ethernet0/4 through Ethernet0/7).',
          ].map((step, i) => (
            <li key={i} className="flex gap-3">
              <span
                className="flex-shrink-0 w-5 h-5 rounded-full bg-blue-500/20 text-blue-300 text-xs font-bold flex items-center justify-center"
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <span className="text-sm text-slate-300 leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
      </SectionCard>
    </div>
  );
}

function MyRoleTab({ a, courseId }: { a: Assignment; courseId: string }) {
  const roleCls = ROLE_COLORS[a.roleKey] ?? 'bg-slate-500/20 text-slate-300 border-slate-500/40';
  return (
    <div className="space-y-5">
      <div className={`flex items-center gap-3 p-5 rounded-2xl border ${roleCls}`}>
        <Shield className="w-8 h-8 opacity-80" />
        <div>
          <p className="text-xs opacity-70">Your Role in {a.podName}</p>
          <p className="text-xl font-bold">{a.roleName}</p>
        </div>
      </div>

      <SectionCard title="Responsibilities">
        <ol className="space-y-3">
          {a.roleResponsibilities.map((r, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-500/20 text-blue-300 text-xs font-bold flex items-center justify-center">{i + 1}</span>
              <p className="text-sm text-slate-300 leading-relaxed">{r}</p>
            </li>
          ))}
        </ol>
      </SectionCard>

      <div className="p-4 bg-slate-800/30 border border-slate-700/30 rounded-xl">
        <p className="text-xs text-slate-400">
          Your role is <strong className="text-slate-300">independent</strong> from your VM assignment. Your role stays the same even if the instructor reassigns your VM. Coordinate with your group before making changes that affect shared devices.
        </p>
      </div>

      {(a.studentNotes ?? []).length > 0 && (
        <SectionCard title="How Your Team Works">
          <ul className="space-y-2">
            {(a.studentNotes ?? []).map((n, i) => (
              <li key={i} className="flex gap-2 text-sm text-slate-300 leading-relaxed">
                <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />{n}
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {/* Firewall Manager: FTDv Setup appears directly below role info.
          Canonical role key is 'firewall-manager'; display name is 'Firewall Manager'. */}
      {a.roleKey === 'firewall-manager' && <FtdvSetupTab a={a} courseId={courseId} />}
    </div>
  );
}

function TopologyTab({ a, courseCode }: { a: Assignment; courseCode: string }) {
  const [fullscreen, setFullscreen] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  if (!a.topologyImageUrl || a.topologyStatus !== 'ready') {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-500 space-y-3">
        <Network className="w-12 h-12 opacity-40" />
        <p className="font-medium text-slate-400">Topology Not Yet Available</p>
        <p className="text-sm text-center max-w-sm">Your instructor has not uploaded the topology diagram for {a.podName} yet. Check back later.</p>
      </div>
    );
  }

  const saveFilename = `${courseCode}-${a.podName}-Topology.png`;
  const handleSave = async () => {
    try {
      const res  = await fetch(a.topologyImageUrl!);
      const blob = await res.blob();
      const file = new File([blob], saveFilename, { type: blob.type || 'image/png' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: `${a.podName} — Network Topology` }); return; }
        catch (shareErr) { if ((shareErr as Error).name === 'AbortError') return; }
      }
      const objUrl = URL.createObjectURL(blob);
      const el = document.createElement('a');
      el.href = objUrl; el.download = saveFilename;
      document.body.appendChild(el); el.click(); document.body.removeChild(el);
      setTimeout(() => URL.revokeObjectURL(objUrl), 10_000);
    } catch {
      setSaveMsg('Could not save. Try long-pressing the image in your browser.');
      setTimeout(() => setSaveMsg(null), 6000);
    }
  };

  return (
    <>
      {fullscreen && (
        <TopologyViewer
          url={a.topologyImageUrl}
          podName={a.podName}
          courseCode={courseCode}
          onClose={() => setFullscreen(false)}
        />
      )}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-slate-400">Click the image to open the full-screen interactive viewer.</p>
          {/* Save Topology — visible at all times (not just in fullscreen) */}
          <button
            onClick={handleSave}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700/60 hover:bg-slate-700 border border-slate-600/50 text-slate-300 hover:text-white text-xs font-medium transition-colors shrink-0"
            aria-label="Save topology image"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Save Topology</span>
            <span className="sm:hidden">Save</span>
          </button>
        </div>
        {saveMsg && (
          <p className="text-xs text-yellow-300 px-1">{saveMsg}</p>
        )}
        <button
          onClick={() => setFullscreen(true)}
          className="w-full group relative overflow-hidden rounded-2xl border border-slate-700/50 hover:border-blue-500/50 transition-colors bg-white"
          aria-label={`Open ${a.podName} topology fullscreen`}
        >
          <img src={a.topologyImageUrl} alt={`${a.podName} network topology`} className="w-full h-auto object-contain max-h-[60vh] p-3" />
          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 flex items-center justify-center transition-all">
            <div className="opacity-0 group-hover:opacity-100 flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900/90 border border-slate-700 text-slate-200 text-sm font-medium transition-opacity">
              <ZoomIn className="w-4 h-4" />Open Fullscreen
            </div>
          </div>
        </button>
      </div>
    </>
  );
}

function SharedSystemsTab({ a }: { a: Assignment }) {
  const studentFtdvInterfaces = a.ftdvInterfaces.filter(i => !['Management', 'Diagnostic', 'Unused'].includes(i.role));

  return (
    <div className="space-y-5">
      {a.sharedSystems.length === 0 && studentFtdvInterfaces.length === 0 && (
        <div className="text-center py-10 text-slate-500 text-sm">No shared systems available for this pod.</div>
      )}

      {a.sharedSystems.map(sys => (
        <SectionCard key={sys.key} title={sys.displayName}>
          <div className="space-y-1 mb-4">
            <div className="flex justify-between py-1.5 border-b border-slate-700/30"><span className="text-xs text-slate-400">IP Address</span><code className="text-sm font-mono text-cyan-300">{sys.address}</code></div>
            {sys.zone && <div className="flex justify-between py-1.5"><span className="text-xs text-slate-400">Zone</span><span className="text-sm text-slate-200">{sys.zone}</span></div>}
          </div>
          {sys.description && <p className="text-xs text-slate-400 mb-4 leading-relaxed">{sys.description}</p>}
          {(sys.services ?? []).length > 0 && (
            <div className="space-y-2 mb-4">
              <h4 className="text-xs font-medium text-slate-400">Access</h4>
              {(sys.services ?? []).map((svc, i) => (
                <div key={i} className="p-3 rounded-xl bg-slate-900/60 border border-slate-700/50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-300">{svc.label}</span>
                    {svc.value && <CopyBtn value={svc.value} label={`Copy ${svc.label}`} />}
                  </div>
                  {svc.value
                    ? <code className={`block mt-1 text-sm font-mono break-all ${svc.kind === 'onion' ? 'text-purple-300' : 'text-cyan-300'}`}>{svc.value}</code>
                    : <p className="mt-1 text-xs text-amber-300">Pending — your instructor will share it.</p>}
                  {svc.note && <p className="mt-1 text-[11px] text-slate-500">{svc.note}</p>}
                </div>
              ))}
            </div>
          )}
          {sys.credentials && (
            <>
              <h4 className="text-xs font-medium text-slate-400 mb-2">Credentials</h4>
              <CredentialRow label="Username" value={sys.credentials.username} />
              <CredentialRow label="Password" value={sys.credentials.password} masked />
            </>
          )}
        </SectionCard>
      ))}

      {studentFtdvInterfaces.length > 0 && (
        <SectionCard title="Firewall (FTDv) — Student-Visible Interfaces">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-slate-400 border-b border-slate-700/50">
                  <th className="text-left pb-2 font-medium">Interface</th>
                  <th className="text-left pb-2 font-medium">Zone</th>
                  <th className="text-left pb-2 font-medium">IP Address</th>
                </tr>
              </thead>
              <tbody>
                {studentFtdvInterfaces.map((iface, i) => (
                  <tr key={i} className="border-b border-slate-700/30 last:border-0">
                    <td className="py-2"><code className="text-cyan-300">{iface.id}</code></td>
                    <td className="py-2 text-slate-300">{iface.role}</td>
                    <td className="py-2"><code className="text-slate-200">{iface.address}/{iface.prefix}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}
    </div>
  );
}

function NetworkDetailsTab({ a }: { a: Assignment }) {
  const studentNetworks = a.networks.filter(n => !n.shared);
  return (
    <div className="space-y-4">
      {studentNetworks.map((net, i) => (
        <SectionCard key={i} title={net.zone}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2">
            <div><span className="text-xs text-slate-500">Subnet</span><p className="font-mono text-sm text-cyan-300">{net.subnet}</p></div>
            {net.gateway && <div><span className="text-xs text-slate-500">Gateway</span><p className="font-mono text-sm text-slate-200">{net.gateway}</p></div>}
            {net.dhcp && <>
              <div><span className="text-xs text-slate-500">DHCP Range</span><p className="font-mono text-sm text-slate-200">{net.dhcp.start} – {net.dhcp.end}</p></div>
              <div><span className="text-xs text-slate-500">DNS Server</span><p className="font-mono text-sm text-slate-200">{net.dhcp.dns[0] ?? '—'}</p></div>
              <div><span className="text-xs text-slate-500">Domain</span><p className="font-mono text-sm text-slate-200">{net.dhcp.domain}</p></div>
            </>}
          </div>
        </SectionCard>
      ))}
      {a.domain && (
        <SectionCard title="Pod Domain">
          <div className="flex items-center gap-3">
            <Globe className="w-5 h-5 text-slate-400" />
            <code className="text-lg font-mono text-cyan-300">{a.domain}</code>
            <CopyBtn value={a.domain} />
          </div>
        </SectionCard>
      )}
    </div>
  );
}

function GroupTab({ a }: { a: Assignment }) {
  return (
    <div className="space-y-4">
      <div className="text-sm text-slate-400">Your group shares {a.podName}. Each member has a unique role and assigned VM.</div>
      <div className="space-y-3">
        {a.group.map((m, i) => {
          const roleCls = ROLE_COLORS[m.roleKey] ?? 'bg-slate-500/20 text-slate-300 border-slate-500/40';
          return (
            <div key={i} className={`flex flex-wrap items-center gap-3 p-4 rounded-xl border ${m.isSelf ? 'bg-blue-500/10 border-blue-500/30' : 'bg-slate-800/50 border-slate-700/50'}`}>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-slate-200">{m.name}{m.isSelf && <span className="ml-2 text-xs text-blue-400">(you)</span>}</p>
                <p className="text-xs text-slate-400 mt-0.5">{m.vmName}</p>
              </div>
              <span className={`px-2 py-1 rounded-full text-xs font-medium border ${roleCls}`}>{m.roleName}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CloudTab({ a, courseId, onSaved }: { a: Assignment; courseId: string; onSaved: () => void }) {
  const c = a.cloudAccess!;
  const provider = c.provider || 'Cloud';
  const [pub, setPub] = useState(a.cloudInstance?.publicIp ?? '');
  const [priv, setPriv] = useState(a.cloudInstance?.privateIp ?? '');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function save() {
    setSaving(true); setMsg(null);
    try {
      const r = await fetch('/api/student/lab-cloud-instance', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId, publicIp: pub.trim(), privateIp: priv.trim() }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setMsg({ ok: false, text: d.error ?? 'Could not save.' });
      else { setMsg({ ok: true, text: 'Saved — your whole pod can see these addresses.' }); onSaved(); }
    } finally { setSaving(false); }
  }

  const Row = ({ label, value }: { label: string; value: string }) => (
    <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-700/40 last:border-0">
      <span className="text-xs text-slate-400 shrink-0">{label}</span>
      <span className="flex items-center gap-2 min-w-0"><code className="text-sm font-mono text-cyan-300 truncate">{value}</code><CopyBtn value={value} /></span>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3 p-4 rounded-2xl border border-orange-500/30 bg-gradient-to-br from-orange-900/20 via-slate-800 to-slate-800">
        <Cloud className="w-7 h-7 text-orange-300" />
        <div>
          <p className="text-sm font-semibold text-slate-100">{provider} access for {a.podName}</p>
          <p className="text-xs text-slate-400">Your pod's own {provider} account. Everyone in {a.podName} shares this login — use only your pod's resources.</p>
        </div>
      </div>

      {c.console && (
        <SectionCard title={`${provider} Console Sign-in`}>
          {c.console.url && (
            <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-700/40">
              <span className="text-xs text-slate-400 shrink-0">Sign-in URL</span>
              <span className="flex items-center gap-2 min-w-0">
                <a href={c.console.url} target="_blank" rel="noopener noreferrer" className="text-sm font-mono text-blue-300 hover:text-blue-200 underline truncate">{c.console.url}</a>
                <CopyBtn value={c.console.url} />
              </span>
            </div>
          )}
          {c.console.username && <CredentialRow label="Username" value={c.console.username} />}
          {c.console.password && <CredentialRow label="Password" value={c.console.password} masked />}
          {c.region?.code && (
            <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
              <Globe className="w-3.5 h-3.5" /> Region: <strong className="text-slate-200">{c.region.name ?? c.region.code}</strong>
              <code className="text-cyan-300">{c.region.code}</code><CopyBtn value={c.region.code} />
            </div>
          )}
        </SectionCard>
      )}

      {c.subnet && (
        <SectionCard title="Your Pod's Subnet">
          {c.subnet.name && <Row label="Subnet name" value={c.subnet.name} />}
          {c.subnet.cidr && <Row label="IPv4 CIDR" value={c.subnet.cidr} />}
        </SectionCard>
      )}

      {c.instance && (
        <SectionCard title={`${c.instance.type?.includes('Ubuntu') ? 'Ubuntu ' : ''}EC2 Instance (you create this)`}>
          {c.instance.name && <Row label="Instance name" value={c.instance.name} />}
          {c.instance.type && <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-700/40"><span className="text-xs text-slate-400">Image</span><span className="text-sm text-slate-200">{c.instance.type}</span></div>}
          {c.subnet?.name && <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-700/40"><span className="text-xs text-slate-400">Launch in subnet</span><span className="text-sm text-slate-200">{c.subnet.name}</span></div>}
          {c.region?.code && <div className="flex items-center justify-between gap-3 py-2"><span className="text-xs text-slate-400">Region</span><span className="text-sm text-slate-200">{c.region.name ?? ''} ({c.region.code})</span></div>}
          {c.instance.note && <p className="mt-3 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg p-2.5">{c.instance.note}</p>}

          <div className="mt-4 pt-4 border-t border-slate-700/50 space-y-3">
            <p className="text-xs font-semibold text-slate-300">Once your instance is running, record its addresses for your pod:</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-[11px] text-slate-400">Public IPv4
                <input value={pub} onChange={e => setPub(e.target.value)} placeholder="e.g. 18.217.10.25" className="mt-1 w-full bg-slate-900 border border-slate-600 focus:border-orange-400 rounded-lg px-3 py-2 text-sm font-mono text-slate-100 outline-none" />
              </label>
              <label className="text-[11px] text-slate-400">Private IPv4
                <input value={priv} onChange={e => setPriv(e.target.value)} placeholder="e.g. 10.120.1.25" className="mt-1 w-full bg-slate-900 border border-slate-600 focus:border-orange-400 rounded-lg px-3 py-2 text-sm font-mono text-slate-100 outline-none" />
              </label>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <button onClick={save} disabled={saving} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-sm font-semibold"><Save className="w-4 h-4" />{saving ? 'Saving…' : 'Save addresses'}</button>
              {a.cloudInstance?.updatedAt && <span className="text-[11px] text-slate-500">Last saved by {a.cloudInstance.updatedByName} · {new Date(a.cloudInstance.updatedAt).toLocaleString()}</span>}
            </div>
            {msg && <p className={`text-xs ${msg.ok ? 'text-emerald-300' : 'text-red-300'}`}>{msg.text}</p>}
          </div>
        </SectionCard>
      )}
    </div>
  );
}

function HandoutTab({ a, activeSection, user }: { a: Assignment; activeSection: any; user: any }) {
  const [generating, setGenerating] = useState(false);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const studentName = `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() || user?.username || 'Student';
      const courseCode = activeSection?.courseCode ?? '';
      const courseTitle = activeSection?.title ?? '';
      generateHandoutPdf(a, courseCode, courseTitle, studentName);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionCard title="Personalized Lab Handout">
        <p className="text-sm text-slate-400 mb-4 leading-relaxed">
          Download your personalized PDF handout. It reflects your <strong className="text-slate-300">current assignment</strong> — if your instructor changes your VM or role, download a new one.
        </p>
        <div className="text-xs text-slate-500 space-y-1 mb-5">
          <p className="font-medium text-slate-400 mb-2">Includes:</p>
          {[
            'Your name, course, and pod',
            'Assigned VM and RDP connection details',
            'Your credentials (username & password)',
            'Your role and responsibilities',
            ...(a.sharedSystems.length > 0 ? [`Shared systems (${a.sharedSystems.map(s => s.displayName).join(', ')})`] : []),
            a.networks.some(n => n.dhcp) ? 'Network addressing and DHCP details' : 'Network addressing',
            ...(a.ftdvInterfaces.length > 0 ? ['Firewall interface gateways'] : []),
            'Group roster',
            'Lab boundary statement',
          ].map(item => (
            <p key={item} className="flex items-center gap-2"><Check className="w-3 h-3 text-emerald-400" />{item}</p>
          ))}
        </div>
        <button onClick={handleGenerate} disabled={generating}
          className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 text-white font-semibold text-sm transition-colors">
          {generating ? <><Loader2 className="w-4 h-4 animate-spin" />Generating PDF...</> : <><Download className="w-4 h-4" />Download PDF Handout</>}
        </button>
      </SectionCard>

      <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl">
        <p className="text-xs text-amber-300">
          <strong>Lab Boundary:</strong> You are authorized to use only the devices assigned to {a.podName}. Do not access other pods, physical infrastructure, or systems outside your assignment.
        </p>
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function PodsPage() {
  const { user, activeSection } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assigned, setAssigned] = useState(false);
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('overview');

  const courseId = activeSection?.sectionId ?? '';

  const load = useCallback(async () => {
    if (!courseId) { setLoading(false); return; }
    setLoading(true); setError(null);
    try {
      const res = await fetch(`/api/student/lab-assignment?courseId=${courseId}`, { credentials: 'include' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setAssigned(data.assigned ?? false);
      setAssignment(data.assignment ?? null);
    } catch (e: any) {
      setError(e.message ?? 'Failed to load lab assignment');
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        <p>Loading lab assignment…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <AlertCircle className="w-8 h-8 text-red-400" />
        <p className="text-slate-400">{error}</p>
        <button onClick={load} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm transition-colors">
          <RefreshCw className="w-4 h-4" />Retry
        </button>
      </div>
    );
  }

  if (!assigned || !assignment) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center px-4">
        <div className="w-16 h-16 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center">
          <Server className="w-8 h-8 text-slate-500" />
        </div>
        <h2 className="text-xl font-semibold text-slate-300">No Lab Pod Assigned</h2>
        <p className="text-slate-500 max-w-md leading-relaxed">
          Your instructor has not assigned you to a lab pod yet for <strong className="text-slate-400">{activeSection?.courseCode}</strong>. Check back after your next class session.
        </p>
      </div>
    );
  }

  const a = assignment;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      {/* Page header */}
      <div>
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-white">Lab Pods</h1>
          <button onClick={load} className="p-2 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors" title="Refresh"><RefreshCw className="w-4 h-4" /></button>
        </div>
        <p className="text-sm text-slate-400 mt-0.5">{activeSection?.courseCode} — {activeSection?.title}</p>
      </div>

      {/* Tab navigation — horizontal scrollable */}
      <div className="overflow-x-auto -mx-4 px-4">
        <div className="flex gap-1 min-w-max">
          {[
            // Cloud tab (e.g. AWS) sits right after Overview, only for pods that have it
            TABS[0],
            ...(a.cloudAccess ? [{ id: 'cloud' as Tab, label: a.cloudAccess.provider || 'Cloud', icon: Cloud }] : []),
            ...TABS.slice(1),
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${active ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'}`}>
                <Icon className="w-3.5 h-3.5" />{tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab content */}
      <div>
        {activeTab === 'overview'  && <OverviewTab a={a} courseCode={activeSection?.courseCode ?? ''} courseId={courseId} />}
        {activeTab === 'my-vm'     && <MyVmTab a={a} />}
        {activeTab === 'my-role'   && <MyRoleTab a={a} courseId={courseId} />}
        {activeTab === 'topology'  && <TopologyTab a={a} courseCode={activeSection?.courseCode ?? ''} />}
        {activeTab === 'shared'    && <SharedSystemsTab a={a} />}
        {activeTab === 'network'   && <NetworkDetailsTab a={a} />}
        {activeTab === 'group'     && <GroupTab a={a} />}
        {activeTab === 'handout'   && <HandoutTab a={a} activeSection={activeSection} user={user} />}
        {activeTab === 'cloud' && a.cloudAccess && <CloudTab a={a} courseId={courseId} onSaved={load} />}
      </div>
    </div>
  );
}
