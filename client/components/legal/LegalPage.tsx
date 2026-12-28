import Link from 'next/link';
import { Screen, TopBar } from '@/components/ui/Screen';
import { LEGAL_UPDATED, OPERATOR } from '@/lib/legal';

export function EmailLink() {
  return <a href={`mailto:${OPERATOR.email}`} className="font-semibold text-primary-700 underline">{OPERATOR.email}</a>;
}

export function LegalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 text-[15px] leading-7 text-slate-700 [&_a]:font-semibold [&_a]:text-primary-700 [&_a]:underline [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
      <h2 className="text-lg font-bold text-ink">{title}</h2>
      {children}
    </section>
  );
}

export function LegalLinks({ className = '' }: { className?: string }) {
  return (
    <nav aria-label="Legal" className={`flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm font-semibold text-slate-600 ${className}`}>
      <Link href="/privacy" className="hover:underline">Privacy policy</Link>
      <Link href="/terms" className="hover:underline">Terms of use</Link>
      <Link href="/delete-account" className="hover:underline">Delete account</Link>
    </nav>
  );
}

// Shared shell for the privacy policy and terms: public, readable without signing in.
export default function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Screen wide>
      <TopBar back={true} title={title} />
      <article className="glass-card mt-2 space-y-8 bg-white/75 p-5 md:p-8">
        <p className="text-sm text-slate-600">HandyMan · Last updated {LEGAL_UPDATED}</p>
        {children}
      </article>
      <LegalLinks className="mt-6" />
    </Screen>
  );
}
