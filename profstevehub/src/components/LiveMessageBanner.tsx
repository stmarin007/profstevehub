import { useEffect, useState, useCallback, useRef } from 'react';
import { Megaphone, X, Bell } from 'lucide-react';
import { useAuthStore } from '../store';

interface LiveMessage {
  messageId: string;
  message: string;
  type: 'live' | 'page';
  sentAt: string;
  expiresAt: string;
}

export default function LiveMessageBanner() {
  const { user, activeSection } = useAuthStore();
  const [messages, setMessages]     = useState<LiveMessage[]>([]);
  const [dismissed, setDismissed]   = useState<Set<string>>(new Set());
  const [toastQueue, setToastQueue] = useState<LiveMessage[]>([]);

  // Use a ref for seen IDs so updates don't recreate fetchMessages on every seen message
  // (a stale useState in useCallback deps caused triple-toasts)
  const seenIdsRef = useRef<Set<string>>(new Set());

  const courseId = activeSection?.sectionId ?? '';

  const fetchMessages = useCallback(async () => {
    if (!courseId) return;
    try {
      const r = await fetch(`/api/student/messages?courseId=${courseId}`);
      if (!r.ok) return;
      const { messages: msgs } = await r.json() as { messages: LiveMessage[] };
      setMessages(msgs);
      // Toast only messages we haven't seen yet — ref is always current
      const newLive = msgs.filter(m => m.type === 'live' && !seenIdsRef.current.has(m.messageId));
      if (newLive.length > 0) {
        newLive.forEach(m => seenIdsRef.current.add(m.messageId));
        setToastQueue(prev => [...prev, ...newLive]);
      }
    } catch {}
    // Heartbeat — lets instructor see online students in Communications tab
    try {
      await fetch('/api/student/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId }),
      });
    } catch {}
  }, [courseId]); // seenIds removed — using ref instead

  // Poll every 10 seconds; restart when fetchMessages ref changes (courseId change)
  useEffect(() => {
    if (!courseId) return;
    fetchMessages();
    const id = setInterval(fetchMessages, 10000);
    return () => clearInterval(id);
  }, [fetchMessages]);

  // Early return AFTER all hooks
  if (!user || user.role === 'instructor') return null;

  async function dismiss(messageId: string) {
    setDismissed(prev => new Set([...prev, messageId]));
    setToastQueue(prev => prev.filter(m => m.messageId !== messageId));
    await fetch('/api/student/dismiss-message', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId }),
    });
  }

  const pageMessages = messages.filter(m => m.type === 'page' && !dismissed.has(m.messageId));
  const visibleToasts = toastQueue.filter(m => !dismissed.has(m.messageId)).slice(0, 3);

  return (
    <>
      {/* Page notification banners (persistent) */}
      {pageMessages.map(m => (
        <div key={m.messageId}
          className="flex items-start gap-3 px-4 py-3 bg-blue-900/40 border-b border-blue-700/30 animate-in slide-in-from-top-2">
          <Bell className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
          <p className="flex-1 text-sm text-blue-200">{m.message}</p>
          <button onClick={() => dismiss(m.messageId)} className="text-blue-400 hover:text-blue-200 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}

      {/* Live toast notifications (bottom-right) */}
      <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm w-full pointer-events-none">
        {visibleToasts.map(m => (
          <div key={m.messageId}
            className="pointer-events-auto flex items-start gap-3 bg-slate-800 border border-amber-500/40 rounded-xl p-4 shadow-xl shadow-black/40 animate-in slide-in-from-bottom-2">
            <Megaphone className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-amber-400 mb-0.5">Instructor Live Message</p>
              <p className="text-sm text-slate-200">{m.message}</p>
            </div>
            <button onClick={() => dismiss(m.messageId)} className="text-slate-500 hover:text-slate-300 transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
