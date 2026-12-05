import Link from 'next/link';
import { BrandMark } from './Screen';

// Hero photos from the Stitch sign-in / sign-up screens, shown in a 12s crossfade.
const HERO_PHOTOS = [
  { key: 'plumber', src: '/auth/plumber.jpg', alt: 'Smiling plumber in a clean uniform holding a wrench in a bright kitchen' },
  { key: 'electrician', src: '/auth/electrician.jpg', alt: 'Friendly electrician holding a digital multimeter in a sunlit living room' },
  { key: 'carpenter', src: '/auth/carpenter.jpg', alt: 'Friendly carpenter holding a tape measure and hammer in a bright home' },
] as const;

export type HeroPhoto = (typeof HERO_PHOTOS)[number]['key'];

// Sign-in style from Stitch: a hero band on top and a rounded sheet with the form.
export default function AuthLayout({
  eyebrow = 'Home services',
  tagline = 'Trusted pros at your doorstep',
  firstPhoto = 'plumber',
  title,
  subtitle,
  children,
  footer,
}: {
  eyebrow?: string;
  tagline?: string;
  /** Which hero photo the crossfade starts with. */
  firstPhoto?: HeroPhoto;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const start = HERO_PHOTOS.findIndex((photo) => photo.key === firstPhoto);
  const photos = [...HERO_PHOTOS.slice(start), ...HERO_PHOTOS.slice(0, start)];

  return (
    <main className="min-h-screen bg-[#e7efe9] md:grid md:place-items-center md:p-8">
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col overflow-hidden md:min-h-0 md:rounded-[2rem] md:shadow-[0_30px_80px_rgba(18,28,42,.18)]">
        <section className="relative flex h-64 shrink-0 flex-col justify-between overflow-hidden bg-[linear-gradient(160deg,#5f7d73_0%,#8aa69c_45%,#c9b98a_100%)] px-6 pb-12 pt-6 text-white">
          <div className="absolute inset-0">
            {photos.map((photo, index) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={photo.key}
                src={photo.src}
                alt={photo.alt}
                className="hero-slide absolute inset-0 h-full w-full object-cover object-center"
                style={{ animationDelay: `${index * 4}s` }}
                decoding="async"
              />
            ))}
          </div>
          {/* Stitch overlay keeps the brand pill and tagline readable. */}
          <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-slate-900/35 via-slate-900/20 to-slate-900/70" />
          <Link href="/" className="relative w-fit"><BrandMark /></Link>
          <div className="relative">
            <p className="text-xs font-bold uppercase tracking-[.16em] text-primary-200">{eyebrow}</p>
            <p className="mt-1 text-[22px] font-bold leading-tight">{tagline}</p>
          </div>
        </section>
        <section className="relative -mt-7 flex flex-1 flex-col rounded-t-[2rem] bg-gradient-to-b from-[#f8f9ff] via-[#fbf7ee] to-[#fbefd2] px-6 pb-8 pt-8">
          <h1 className="text-[30px] font-bold leading-tight tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-[15px] text-slate-600">{subtitle}</p>}
          <div className="mt-6 flex-1">{children}</div>
          {footer && <div className="mt-8 text-center text-sm text-slate-600">{footer}</div>}
        </section>
      </div>
    </main>
  );
}

export function IconField({
  id,
  label,
  icon,
  right,
  labelRight,
  ...input
}: React.InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  icon: React.ReactNode;
  right?: React.ReactNode;
  labelRight?: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor={id} className="text-sm font-semibold text-slate-700">{label}</label>
        {labelRight}
      </div>
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 transition focus-within:border-primary-400 focus-within:ring-4 focus-within:ring-primary-200/60">
        <span className="text-slate-500">{icon}</span>
        <input id={id} {...input} className="min-w-0 flex-1 bg-transparent py-3.5 text-[15px] text-ink placeholder:text-slate-400 focus:outline-none" />
        {right}
      </div>
    </div>
  );
}
