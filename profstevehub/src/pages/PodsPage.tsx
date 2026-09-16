import { useEffect, useState } from 'react';
import { useAuthStore, usePodsStore } from '../store';
import { Server, Copy, Check, Monitor, Network, ZoomIn, X, RefreshCw } from 'lucide-react';

interface DeviceInterface {
  name: string;
  ip: string;
  description?: string;
}

interface Device {
  deviceId: string;
  name: string;
  type: string;
  interfaces: DeviceInterface[];
  notes?: string;
}

interface PodData {
  podId: string;
  podName: string;
  rdpHost: string;
  topologyImageUrl: string | null;
  notes: string;
  devices: Device[];
}

interface AssignmentData {
  vmName: string;
  natPort: number | null;
  notes: string;
  assignedAt: string;
}

const DEVICE_TYPE_COLORS: Record<string, string> = {
  router:       'bg-blue-500/20 text-blue-300 border-blue-500/30',
  switch:       'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
  firewall:     'bg-red-500/20 text-red-300 border-red-500/30',
  server:       'bg-purple-500/20 text-purple-300 border-purple-500/30',
  vm:           'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  'access-point': 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  other:        'bg-slate-500/20 text-slate-300 border-slate-500/30',
};

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard not available */ }
  }
  return (
    <button
      onClick={copy}
      title={`Copy ${label}`}
      className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 hover:text-slate-100 text-xs transition-colors"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? 'Copied!' : 'Copy'}
    </button>
  );
}

export default function PodsPage() {
  const { activeSection } = useAuthStore();
  const { setHasPods } = usePodsStore();

  const [loading, setLoading]       = useState(true);
  const [hasPods, setHasPods_]      = useState<boolean | null>(null);
  const [assigned, setAssigned]     = useState(false);
  const [pod, setPod]               = useState<PodData | null>(null);
  const [assignment, setAssignment] = useState<AssignmentData | null>(null);
  const [topoOpen, setTopoOpen]     = useState(false);

  async function load() {
    const courseId = activeSection?.sectionId;
    if (!courseId) { setLoading(false); return; }
    setLoading(true);
    try {
      const r = await fetch(`/api/student/my-pod?courseId=${courseId}`);
      if (r.ok) {
        const d = await r.json();
        setHasPods_(d.hasPods);
        setAssigned(d.assigned);
        setPod(d.pod ?? null);
        setAssignment(d.assignment ?? null);
        // Update global store so sidebar can react
        setHasPods(courseId, d.hasPods);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [activeSection?.sectionId]);

  const courseName = activeSection
    ? `${activeSection.courseCode} — ${activeSection.title}`
    : '';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-600/20 border border-indigo-500/30">
            <Server className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-100">Lab Pods</h1>
            {courseName && <p className="text-xs text-slate-500 mt-0.5">{courseName}</p>}
          </div>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-500">
          <RefreshCw className="w-5 h-5 animate-spin mr-2" /> Loading…
        </div>
      ) : hasPods === false ? (
        /* No pods configured for this course */
        <div className="rounded-2xl bg-slate-800 border border-slate-700 p-12 text-center">
          <Server className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400 font-medium">No lab pods configured for this course yet.</p>
          <p className="text-slate-500 text-sm mt-1">Check back once your instructor has set up the lab environment.</p>
        </div>
      ) : !assigned ? (
        /* Pods exist but student not yet assigned */
        <div className="rounded-2xl bg-slate-800 border border-slate-700 p-12 text-center">
          <Monitor className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400 font-medium">You haven't been assigned to a pod yet.</p>
          <p className="text-slate-500 text-sm mt-1">Your instructor will assign you to a lab pod shortly.</p>
        </div>
      ) : pod && assignment ? (
        /* Full pod card */
        <div className="space-y-4">
          {/* Pod identity */}
          <div className="rounded-2xl bg-slate-800 border border-slate-700 px-6 py-5">
            <div className="flex items-center gap-3 mb-1">
              <span className="text-xs font-semibold uppercase tracking-widest text-indigo-400">Your Lab Pod</span>
            </div>
            <h2 className="text-2xl font-bold text-slate-100">{pod.podName}</h2>
            {pod.notes && <p className="text-sm text-slate-400 mt-1">{pod.notes}</p>}
          </div>

          {/* Jump VM access */}
          <div className="rounded-2xl bg-slate-800 border border-slate-700 px-6 py-5 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-400 flex items-center gap-2">
              <Monitor className="w-4 h-4" /> Your Jump VM Access
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {assignment.vmName && (
                <div className="bg-slate-700/50 rounded-xl px-4 py-3">
                  <p className="text-xs text-slate-500 mb-1">VM Name</p>
                  <p className="text-slate-100 font-mono font-semibold">{assignment.vmName}</p>
                </div>
              )}
              <div className="bg-slate-700/50 rounded-xl px-4 py-3">
                <p className="text-xs text-slate-500 mb-1">RDP Host</p>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-slate-100 font-mono font-semibold">{pod.rdpHost}</p>
                  <CopyButton value={pod.rdpHost} label="RDP host" />
                </div>
              </div>
              {assignment.natPort != null && (
                <div className="bg-slate-700/50 rounded-xl px-4 py-3">
                  <p className="text-xs text-slate-500 mb-1">NAT Port</p>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-slate-100 font-mono font-semibold">{assignment.natPort}</p>
                    <CopyButton value={String(assignment.natPort)} label="NAT port" />
                  </div>
                </div>
              )}
              {/* Full RDP string */}
              {assignment.natPort != null && (
                <div className="bg-indigo-900/30 border border-indigo-700/30 rounded-xl px-4 py-3">
                  <p className="text-xs text-indigo-400 mb-1">Full RDP Address</p>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-indigo-200 font-mono font-semibold">{pod.rdpHost}:{assignment.natPort}</p>
                    <CopyButton value={`${pod.rdpHost}:${assignment.natPort}`} label="RDP address" />
                  </div>
                </div>
              )}
            </div>
            {assignment.notes && (
              <div className="bg-amber-900/20 border border-amber-700/30 rounded-xl px-4 py-3">
                <p className="text-xs text-amber-400 mb-1">Notes from Instructor</p>
                <p className="text-amber-200 text-sm">{assignment.notes}</p>
              </div>
            )}
          </div>

          {/* Topology image */}
          {pod.topologyImageUrl && (
            <div className="rounded-2xl bg-slate-800 border border-slate-700 px-6 py-5">
              <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-400 flex items-center gap-2 mb-4">
                <Network className="w-4 h-4" /> Network Topology
              </h3>
              <div
                className="relative rounded-xl overflow-hidden border border-slate-700 cursor-zoom-in"
                onClick={() => setTopoOpen(true)}
              >
                <img
                  src={pod.topologyImageUrl}
                  alt="Network topology diagram"
                  className="w-full object-contain max-h-80"
                />
                <div className="absolute inset-0 bg-black/0 hover:bg-black/20 transition-colors flex items-center justify-center">
                  <ZoomIn className="w-8 h-8 text-white opacity-0 hover:opacity-100 transition-opacity drop-shadow-lg" />
                </div>
              </div>
              <p className="text-xs text-slate-500 mt-2 text-center">Click to view full screen</p>
            </div>
          )}

          {/* Devices & IP addressing */}
          {pod.devices.length > 0 && (
            <div className="rounded-2xl bg-slate-800 border border-slate-700 px-6 py-5">
              <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-400 flex items-center gap-2 mb-4">
                <Network className="w-4 h-4" /> Devices &amp; IP Addressing
              </h3>
              <div className="space-y-3">
                {pod.devices.map((device) => (
                  <div key={device.deviceId} className="rounded-xl bg-slate-700/40 border border-slate-600/50 overflow-hidden">
                    <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-600/50">
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${DEVICE_TYPE_COLORS[device.type] ?? DEVICE_TYPE_COLORS.other}`}>
                        {device.type}
                      </span>
                      <span className="font-semibold text-slate-100 text-sm">{device.name}</span>
                      {device.notes && <span className="text-xs text-slate-500 ml-auto">{device.notes}</span>}
                    </div>
                    {device.interfaces.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-slate-500 border-b border-slate-600/50">
                              <th className="text-left px-4 py-2 font-medium">Interface</th>
                              <th className="text-left px-4 py-2 font-medium">IP / CIDR</th>
                              <th className="text-left px-4 py-2 font-medium hidden sm:table-cell">Description</th>
                            </tr>
                          </thead>
                          <tbody>
                            {device.interfaces.map((iface, idx) => (
                              <tr key={idx} className="border-b border-slate-600/30 last:border-0">
                                <td className="px-4 py-2 font-mono text-slate-300">{iface.name}</td>
                                <td className="px-4 py-2 font-mono text-emerald-300">{iface.ip}</td>
                                <td className="px-4 py-2 text-slate-500 hidden sm:table-cell">{iface.description ?? ''}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* Topology fullscreen overlay */}
      {topoOpen && pod?.topologyImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setTopoOpen(false)}
        >
          <button
            className="absolute top-4 right-4 p-2 rounded-full bg-slate-800 text-slate-300 hover:text-white transition-colors"
            onClick={() => setTopoOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={pod.topologyImageUrl}
            alt="Network topology diagram — full screen"
            className="max-w-full max-h-full object-contain rounded-xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
