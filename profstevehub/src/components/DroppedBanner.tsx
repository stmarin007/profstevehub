import { useEffect, useState } from 'react';
import { useAuthStore } from '../store';

/** Students only: shows a notice when they were marked as dropped from the course they're viewing. */
export default function DroppedBanner() {
  const { user, activeSection } = useAuthStore();
  const courseId = activeSection?.sectionId ?? '';
  const [dropped, setDropped] = useState<{ droppedAt: string } | null>(null);

  useEffect(() => {
    setDropped(null);
    if (!user || user.role === 'instructor' || !courseId) return;
    let alive = true;
    fetch('/api/student/courses', { credentials: 'include' })
      .then(r => (r.ok ? r.json() : []))
      .then((list: any[]) => {
        const c = Array.isArray(list) ? list.find(x => x.courseId === courseId) : null;
        if (alive && c?.status === 'dropped') setDropped({ droppedAt: c.droppedAt ?? '' });
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [user, courseId]);

  if (!dropped) return null;
  return (
    <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
      <strong>You've been marked as dropped from {activeSection?.courseCode}</strong>
      {dropped.droppedAt ? ` (${new Date(dropped.droppedAt).toLocaleDateString()})` : ''}. You can still view your past work and feedback, but submissions and responses are closed.
    </div>
  );
}
