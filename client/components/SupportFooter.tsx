'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';

export default function SupportFooter() {
  const [config, setConfig] = useState<{ supportEmail: string; supportPhones: string[]; serviceArea: string } | null>(null);
  useEffect(() => { api.get('/config').then(response => setConfig(response.data)).catch(() => {}); }, []);
  return <footer className="border-t bg-white px-4 py-6 text-center text-sm text-gray-700">
    <div className="flex flex-wrap justify-center gap-4">
      <Link href="/privacy" className="underline">Privacy</Link>
      <Link href="/terms" className="underline">Service and payment terms</Link>
      {config?.supportEmail && <a href={`mailto:${config.supportEmail}`} className="underline">{config.supportEmail}</a>}
      {config?.supportPhones.map(phone => <a key={phone} href={`tel:${phone}`} className="underline">{phone}</a>)}
    </div>
    {config?.serviceArea && <p className="mt-2">Serving {config.serviceArea}</p>}
  </footer>;
}
