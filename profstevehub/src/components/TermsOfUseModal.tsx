import { useState, useRef } from 'react';
import { Shield, CheckSquare } from 'lucide-react';

interface Props {
  onAccept: () => void;
}

const TOS_TEXT = `PROFSTEVE HUB — TERMS OF USE
Last updated: September 2026

Please read these Terms of Use carefully before using this platform.

1. INDEPENDENT SUPPLEMENTAL TOOL
This platform ("ProfSteve Hub") is an independent, supplemental educational tool developed and maintained by the instructor. It is NOT mandated, sponsored, endorsed, or affiliated with Collin College or any other educational institution. Use of this platform is entirely voluntary.

2. DOES NOT REPLACE OFFICIAL PLATFORMS
This platform does NOT replace Canvas or any official Learning Management System (LMS) provided by your institution. Canvas remains the official platform for all course submissions, communications, and records. Any submissions made through this platform are optional copies only.

3. GRADES AND POINTS ARE UNOFFICIAL
Any grades, scores, or extra credit points displayed on this platform are for tracking and visualization purposes only. They do NOT reflect your official final grades. Official grades are recorded exclusively in your institution's systems (e.g., Banner, Canvas). The instructor is not obligated to apply any points shown here to your final grade without separate confirmation.

4. NOT CONNECTED TO INSTITUTIONAL SYSTEMS
This platform is not integrated with, connected to, or authorized by your institution's LMS, student information system (SIS), or any other official institutional system. Data entered here does not automatically appear in official systems.

5. DATA COLLECTION AND PRIVACY
This platform may collect the following data for course management purposes only:
  • Login timestamps and activity logs
  • Assignment submissions (text or files) you voluntarily provide
  • Quiz responses and scores
  • Participation metrics

This platform does NOT sell, share, or transfer your personal data to any third parties. Data is stored securely on Microsoft Azure cloud infrastructure. In compliance with FERPA, your education records are protected and will not be disclosed without your consent except as permitted by law.

6. ACCEPTABLE USE
You agree to use this platform in good faith for educational purposes. You must NOT:
  • Attempt to hack, exploit, reverse-engineer, or manipulate this platform
  • Access other users' accounts or data
  • Submit malicious code, scripts, or files
  • Use this platform for any purpose unrelated to your coursework
  • Circumvent any security or authentication measures

Violations may result in immediate removal from the platform and may be reported to institutional authorities.

7. ACADEMIC INTEGRITY
All work submitted through this platform must be your own. Submission of work that violates your institution's Academic Integrity Policy, including plagiarism and unauthorized collaboration, remains prohibited regardless of the platform used.

8. NO WARRANTY / LIMITATION OF LIABILITY
This platform is provided "as-is" without warranties of any kind. The instructor is not liable for technical issues, data loss, downtime, or any other issues arising from use of this platform. Always keep your own copies of submitted work.

9. CHANGES TO TERMS
These Terms may be updated at any time. Continued use of the platform after updates constitutes acceptance of the revised Terms.

10. COMMUNITY COLLEGE POLICIES
By using this platform, you agree to abide by all applicable Collin College policies, including the Student Code of Conduct, Academic Integrity Policy, and Acceptable Use Policy for technology resources.

By clicking "I Accept & Continue", you acknowledge that you have read, understood, and agree to these Terms of Use.`;

export default function TermsOfUseModal({ onAccept }: Props) {
  const [agreed, setAgreed]     = useState(false);
  const [loading, setLoading]   = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  async function handleAccept() {
    if (!agreed) return;
    setLoading(true);
    try {
      await fetch('/api/student/accept-tos', { method: 'POST' });
    } catch {}
    onAccept();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-sm p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl flex flex-col max-h-[90vh] shadow-2xl">
        {/* Header */}
        <div className="flex items-center gap-3 p-6 border-b border-slate-700">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
            <Shield className="w-5 h-5 text-blue-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-100">Terms of Use</h2>
            <p className="text-slate-400 text-xs">ProfSteve Hub — Please read before continuing</p>
          </div>
        </div>

        {/* Scrollable TOS */}
        <div ref={scrollRef} className="overflow-y-auto flex-1 p-6">
          <pre className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap font-sans">{TOS_TEXT}</pre>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-slate-700 space-y-4">
          <label className="flex items-start gap-3 cursor-pointer group">
            <div className={`mt-0.5 w-5 h-5 flex-shrink-0 rounded border-2 flex items-center justify-center transition-colors
              ${agreed ? 'bg-blue-500 border-blue-500' : 'border-slate-500 group-hover:border-blue-400'}`}
              onClick={() => setAgreed(v => !v)}>
              {agreed && <CheckSquare className="w-3.5 h-3.5 text-white" />}
            </div>
            <span className="text-sm text-slate-300">
              I have read, understood, and agree to the Terms of Use. I understand this platform is supplemental, not official, and does not replace Canvas or my institution's systems.
            </span>
          </label>

          <button
            disabled={!agreed || loading}
            onClick={handleAccept}
            className="w-full py-3 rounded-xl font-semibold text-sm transition-all
              disabled:bg-slate-700 disabled:text-slate-500 disabled:cursor-not-allowed
              enabled:bg-blue-600 enabled:hover:bg-blue-500 enabled:text-white">
            {loading ? 'Saving…' : 'I Accept & Continue →'}
          </button>
        </div>
      </div>
    </div>
  );
}
