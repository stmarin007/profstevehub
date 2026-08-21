import { useState } from 'react';
import { HelpCircle, Lock, Users, Wrench, ChevronDown, ChevronUp, Send } from 'lucide-react';
import { cn } from '../lib';

type QuestionType = 'private' | 'section' | 'technical';

const QUESTION_TYPES: { id: QuestionType; label: string; desc: string; placeholder: string; color: string; icon: any }[] = [
  {
    id: 'private',
    label: 'Private Question',
    desc: 'Ask Prof. Steve privately. Only you and the instructor see this.',
    placeholder: 'Type your private question here...',
    color: 'border-blue-500/40 hover:border-blue-500/70',
    icon: Lock,
  },
  {
    id: 'section',
    label: 'Section Question',
    desc: 'Post to the class. Other students can see and reply.',
    placeholder: 'Ask the class something...',
    color: 'border-cyan-500/40 hover:border-cyan-500/70',
    icon: Users,
  },
  {
    id: 'technical',
    label: 'Technical Issue',
    desc: 'Report a technical problem. Page context is automatically attached.',
    placeholder: 'Describe the technical issue you are experiencing...',
    color: 'border-slate-600 hover:border-slate-500',
    icon: Wrench,
  },
];

const FAQ = [
  { q: 'How do I access my lab environment?', a: 'Lab environments are accessed via the Labs page. Click "Open Lab" on any unlocked lab. You will need your Kali Linux VM running. If you experience access issues, contact Prof. Steve through a Technical Issue report.' },
  { q: 'Where do I submit assignments?', a: 'All official assignment submissions are handled through Canvas. The Assignments page in ProfSteve Hub shows due dates and descriptions, but the submission link will take you to Canvas.' },
  { q: 'My enrollment code is not working?', a: 'Enrollment codes are case-sensitive and expire after 7 days. Verify you are entering the code exactly as provided (format: XXXX-XXXX-XXXX). If the code has expired, contact Prof. Steve to issue a new one.' },
  { q: 'How do I reset my password?', a: 'Password resets are handled by Prof. Steve. Submit a Private Question or email directly. Your username (psh-cy1-###) cannot be changed.' },
  { q: 'Can I switch course sections?', a: 'Section transfers require instructor approval. Contact Prof. Steve via a Private Question with your reason for the request. Transfers are only available in the first two weeks of the term.' },
];

function QuestionCard({ type }: { type: typeof QUESTION_TYPES[0] }) {
  const Icon = type.icon;
  return (
    <div className={cn('rounded-xl bg-slate-800 border p-5 space-y-4 transition-colors', type.color)}>
      <div className="flex items-start gap-3">
        <div className="shrink-0 w-9 h-9 rounded-lg bg-slate-700 flex items-center justify-center">
          <Icon className="w-5 h-5 text-slate-300" />
        </div>
        <div>
          <h3 className="text-slate-100 font-semibold text-sm">{type.label}</h3>
          <p className="text-slate-400 text-xs mt-0.5">{type.desc}</p>
        </div>
      </div>
      <textarea
        placeholder={type.placeholder}
        rows={3}
        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-300 placeholder-slate-600 resize-none focus:outline-none focus:border-blue-500 transition-colors"
      />
      <button className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors">
        <Send className="w-4 h-4" />Send
      </button>
    </div>
  );
}

function FAQItem({ item }: { item: typeof FAQ[0] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl bg-slate-800 border border-slate-700 overflow-hidden">
      <button onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between p-4 hover:bg-slate-700/50 transition-colors text-left">
        <span className="text-slate-200 text-sm font-medium">{item.q}</span>
        {open ? <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />}
      </button>
      {open && (
        <div className="border-t border-slate-700 p-4">
          <p className="text-slate-400 text-sm leading-relaxed">{item.a}</p>
        </div>
      )}
    </div>
  );
}

export default function HelpPage() {
  return (
    <div className="p-4 md:p-6 space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <HelpCircle className="w-6 h-6 text-blue-400" />
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Help</h1>
          <p className="text-slate-400 text-sm">Ask a question or report an issue</p>
        </div>
      </div>

      <div className="grid gap-4">
        {QUESTION_TYPES.map(t => <QuestionCard key={t.id} type={t} />)}
      </div>

      <div>
        <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-3">Frequently Asked Questions</h2>
        <div className="space-y-2">
          {FAQ.map((item, i) => <FAQItem key={i} item={item} />)}
        </div>
      </div>
    </div>
  );
}
