import { BookOpen } from 'lucide-react';

export default function LearnPage() {
  return (
    <div className="p-4 md:p-6 space-y-6 max-w-3xl">
      <div className="flex items-center gap-3 mb-1">
        <BookOpen className="w-6 h-6 text-blue-400" />
        <h1 className="text-2xl font-bold text-slate-100">Learn</h1>
      </div>

      <div className="rounded-2xl bg-slate-800 border border-slate-700 p-12 flex flex-col items-center gap-4 text-center">
        <div className="w-16 h-16 rounded-2xl bg-blue-500/10 flex items-center justify-center">
          <BookOpen className="w-8 h-8 text-blue-400" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-slate-100 mb-2">Modules Coming Soon</h2>
          <p className="text-slate-400 text-sm max-w-sm">
            Course modules will appear here once they are published. Check back closer to your first class.
          </p>
        </div>
      </div>
    </div>
  );
}
