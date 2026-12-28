'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import api from '@/lib/api';
import Icon from '@/components/ui/Icon';

const REASONS = [
  ['HARASSMENT', 'Harassment or threats'],
  ['INAPPROPRIATE', 'Offensive or sexual content'],
  ['SCAM', 'Scam or dishonest pricing'],
  ['SAFETY', 'I felt unsafe'],
  ['FAKE_PROFILE', 'Fake profile or job'],
  ['OTHER', 'Something else'],
] as const;

interface Notice {
  title: string;
  text: string;
}

// Blocking can take the job, chat and this button off the screen at once, so the
// confirmation lives outside them, in <SafetyNotice /> in the root layout.
const useNotice = create<{ notice: Notice | null; show: (notice: Notice | null) => void }>((set) => ({
  notice: null,
  show: (notice) => set({ notice }),
}));

const BACKDROP = 'fixed inset-0 z-[1150] flex items-end justify-center bg-ink/40 text-ink backdrop-blur-sm sm:items-center sm:p-6';
const SHEET = 'max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[2rem] bg-gradient-to-b from-[#f8f9ff] to-[#fbefd2] p-6 shadow-2xl sm:rounded-[2rem]';

export function SafetyNotice() {
  const { notice, show } = useNotice();
  if (!notice) return null;
  return (
    <div className={BACKDROP} role="alertdialog" aria-modal="true" aria-labelledby="notice-title" aria-describedby="notice-text">
      <div className={SHEET}>
        <h2 id="notice-title" className="text-xl font-bold">{notice.title}</h2>
        <p id="notice-text" className="mt-2 text-[15px] leading-7 text-slate-700">{notice.text}</p>
        <button type="button" autoFocus onClick={() => show(null)} className="btn-primary mt-5 w-full">Done</button>
      </div>
    </div>
  );
}

interface ReportBlockProps {
  person: { id: string; name: string };
  jobId?: string;
  /** Called once the person is blocked, so the screen can refresh. */
  onBlocked?: () => void;
  /** Icon-only button, for headers. */
  compact?: boolean;
}

/** "Report or block" button with its dialog. */
export default function ReportBlock({ person, jobId, onBlocked, compact = false }: ReportBlockProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const showNotice = useNotice((state) => state.show);
  const first = person.name.split(' ')[0];

  const start = () => {
    setReason('');
    setDetails('');
    setAlsoBlock(true);
    setError('');
    setOpen(true);
  };

  const close = () => setOpen(false);

  const send = async (action: 'reported' | 'blocked') => {
    setSaving(true);
    setError('');
    try {
      if (action === 'reported') {
        await api.post('/safety/reports', { userId: person.id, jobId, reason, details, block: alsoBlock });
      } else {
        await api.post('/safety/blocks', { userId: person.id });
      }
      const blocked = action === 'blocked' || alsoBlock;
      const blockedText = `You and ${first} can’t message or be matched with each other any more. You can undo this in Settings.`;
      showNotice(action === 'reported'
        ? { title: 'Report sent', text: `Thank you. We aim to review reports within 24 hours.${blocked ? ` ${blockedText}` : ''}` }
        : { title: `${first} is blocked`, text: blockedText });
      setOpen(false);
      if (blocked) onBlocked?.();
    } catch (err: any) {
      setError(err.response?.data?.error || 'That did not go through. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {compact ? (
        <button type="button" onClick={start} aria-label={`Report or block ${first}`} className="glass-circle"><Icon name="flag" /></button>
      ) : (
        <button type="button" onClick={start} className="inline-flex items-center gap-1.5 py-1 text-xs font-semibold text-slate-600 hover:underline"><Icon name="flag" className="h-3.5 w-3.5" />Report or block {first}</button>
      )}

      {/* In a portal: glass cards use backdrop-filter, which would trap a fixed dialog inside them. */}
      {open && createPortal(
        <div className={BACKDROP} role="dialog" aria-modal="true" aria-labelledby="report-title"
          onKeyDown={(event) => { if (event.key === 'Escape') close(); }}
          onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
          <div className={SHEET}>
            <div className="flex items-start justify-between gap-3">
              <h2 id="report-title" className="text-xl font-bold">Report or block {first}</h2>
              <button type="button" autoFocus onClick={close} aria-label="Close" className="glass-circle h-10 w-10 bg-white"><Icon name="close" className="h-4 w-4" /></button>
            </div>

            <form onSubmit={(event) => { event.preventDefault(); void send('reported'); }}>
              <p className="mt-1 text-sm text-slate-600">{first} won’t be told who reported them. If you are in danger, call the emergency services.</p>
              <fieldset className="mt-4 space-y-2">
                <legend className="field-label">What happened?</legend>
                {REASONS.map(([value, label]) => (
                  <label key={value} className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold ${reason === value ? 'border-primary-400 bg-white' : 'border-white/80 bg-white/60'}`}>
                    <input type="radio" name="report-reason" value={value} required checked={reason === value} onChange={() => setReason(value)} className="accent-primary-500" />
                    {label}
                  </label>
                ))}
              </fieldset>
              <label htmlFor="report-details" className="field-label mt-4">Details <span className="font-normal text-slate-500">(optional)</span></label>
              <textarea id="report-details" rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} className="field resize-none" />
              {jobId && <p className="mt-1 text-xs text-slate-600">Recent messages from this job’s chat are sent with the report.</p>}
              <label className="mt-3 flex items-start gap-3 text-sm">
                <input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-primary-500" />
                <span><strong>Block {first} too.</strong> A job that hasn’t started between you goes back to open.</span>
              </label>
              {error && <p role="alert" className="alert-error mt-3">{error}</p>}
              <button type="submit" disabled={saving || !reason} className="btn-primary mt-4 w-full">{saving ? 'Sending…' : 'Send report'}</button>
              <button type="button" disabled={saving} onClick={() => send('blocked')} className="mt-2 w-full py-2 text-sm font-semibold text-slate-700 hover:underline">Only block, don’t report</button>
            </form>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
