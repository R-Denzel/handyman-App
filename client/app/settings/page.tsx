'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { Screen, TopBar, LoadingScreen } from '@/components/ui/Screen';
import Icon from '@/components/ui/Icon';
import { OPERATOR } from '@/lib/legal';

interface Settings {
  email: string;
  hasPassword: boolean;
  googleConnected: boolean;
  aiSuggestions: boolean;
  aiAvailable: boolean;
  hasSavedLocation: boolean;
}

interface BlockedPerson {
  id: string;
  name: string;
}

const row = 'flex w-full items-center gap-3 py-3.5 text-left';

function RowIcon({ name }: { name: string }) {
  return <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-mint-200 text-mint-700"><Icon name={name} className="h-4 w-4" /></span>;
}

function LinkRow({ href, icon, label }: { href: string; icon: string; label: string }) {
  return (
    <Link href={href} className={row}>
      <RowIcon name={icon} />
      <span className="flex-1 text-sm font-semibold">{label}</span>
      <Icon name="forward" className="h-4 w-4 text-slate-500" />
    </Link>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <h2 className="eyebrow mb-2 px-2">{title}</h2>
      <div className="glass-card divide-y divide-white/70 px-5 py-1">{children}</div>
    </section>
  );
}

// Saves the file where the device allows it: a download in browsers, the share
// sheet on phones that can share files.
async function saveFile(name: string, text: string) {
  const file = new File([text], name, { type: 'application/json' });
  const touch = window.matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: name });
    return;
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function SettingsPage() {
  const router = useRouter();
  const { user, authReady, updateUser, clearAuth } = useAuthStore();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [blocked, setBlocked] = useState<BlockedPerson[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      router.replace('/auth/login?next=/settings');
      return;
    }
    Promise.all([api.get('/account'), api.get('/safety/blocks')])
      .then(([account, blocks]) => {
        setSettings(account.data);
        setBlocked(blocks.data);
      })
      .catch(() => setError('Could not load your settings. Check your connection and reload.'));
  }, [authReady, user?.id, router]);

  const run = async (action: () => Promise<string | void>) => {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const done = await action();
      if (done) setMessage(done);
    } catch (err: any) {
      if (err.name !== 'AbortError') setError(err.response?.data?.error || 'That did not work. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const disconnectGoogle = () => run(async () => {
    setSettings((await api.delete('/account/google')).data);
    return 'Google is disconnected. Sign in with your email and password from now on.';
  });

  const toggleAi = (aiSuggestions: boolean) => run(async () => {
    setSettings((await api.patch('/account', { aiSuggestions })).data);
  });

  const removeLocation = () => run(async () => {
    setSettings((await api.delete('/account/location')).data);
    updateUser({ latitude: undefined, longitude: undefined, address: undefined });
    return user?.role === 'HANDYMAN'
      ? 'Your saved location is removed. Customers can’t find you until you add one on your profile.'
      : 'Your saved location is removed.';
  });

  const downloadData = () => run(async () => {
    const { data } = await api.get('/account/export');
    await saveFile('handyman-my-data.json', JSON.stringify(data, null, 2));
  });

  const unblock = (person: BlockedPerson) => run(async () => {
    await api.delete(`/safety/blocks/${person.id}`);
    setBlocked((people) => people.filter((item) => item.id !== person.id));
    return `${person.name} is unblocked.`;
  });

  if (!user) return <LoadingScreen />;

  return (
    <Screen nav={user.role === 'CUSTOMER' ? 'customer' : 'handyman'}>
      <TopBar back={user.role === 'CUSTOMER' ? '/customer/profile' : '/handyman/profile'} title="Settings" />

      {message && <p role="status" className="alert-success mt-2">{message}</p>}
      {error && <p role="alert" className="alert-error mt-2">{error}</p>}

      <Group title="Account">
        <div className={row}>
          <RowIcon name="mail" />
          <div className="min-w-0"><p className="text-xs text-slate-500">Email</p><p className="truncate text-sm font-semibold">{user.email}</p></div>
        </div>
        <LinkRow href="/auth/forgot-password" icon="lock" label={settings && !settings.hasPassword ? 'Set a password' : 'Change password'} />
        {settings?.googleConnected && (
          <div className={row}>
            <RowIcon name="user" />
            <div className="flex-1">
              <p className="text-sm font-semibold">Google is connected</p>
              {!settings.hasPassword && <p className="text-xs text-slate-600">Set a password before you disconnect it.</p>}
            </div>
            <button type="button" onClick={disconnectGoogle} disabled={busy || !settings.hasPassword} className="text-sm font-bold text-primary-700 disabled:opacity-40">Disconnect</button>
          </div>
        )}
      </Group>

      <Group title="Privacy">
        <div className={row}>
          <RowIcon name="pin" />
          <div className="flex-1">
            <p className="text-sm font-semibold">Location</p>
            <p className="text-xs leading-5 text-slate-600">Used only while HandyMan is open. Turn it on or off for HandyMan in your phone or browser settings.</p>
          </div>
        </div>
        {settings?.hasSavedLocation && (
          <div className={row}>
            <RowIcon name="home" />
            <span className="flex-1 text-sm font-semibold">Saved {user.role === 'CUSTOMER' ? 'home' : 'work'} location</span>
            <button type="button" onClick={removeLocation} disabled={busy} className="text-sm font-bold text-primary-700 disabled:opacity-40">Remove</button>
          </div>
        )}
        {user.role === 'CUSTOMER' && settings?.aiAvailable && (
          <label className={`${row} cursor-pointer`}>
            <RowIcon name="sparkle" />
            <span className="flex-1">
              <span className="block text-sm font-semibold">AI service suggestions</span>
              <span className="block text-xs leading-5 text-slate-600">Sends the text of your job description to OpenAI to suggest a service type. Off: we match keywords ourselves.</span>
            </span>
            <input type="checkbox" checked={settings.aiSuggestions} disabled={busy} onChange={(e) => toggleAi(e.target.checked)} className="h-5 w-5 shrink-0 accent-primary-500" />
          </label>
        )}
        <button type="button" onClick={downloadData} disabled={busy} className={row}>
          <RowIcon name="receipt" />
          <span className="flex-1 text-sm font-semibold">Download my data</span>
          <Icon name="forward" className="h-4 w-4 text-slate-500" />
        </button>
      </Group>

      <Group title="Blocked people">
        {blocked.length === 0 ? (
          <p className="py-3.5 text-sm text-slate-600">No one. You can block or report someone from a job or its chat.</p>
        ) : blocked.map((person) => (
          <div key={person.id} className={row}>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{person.name}</span>
            <button type="button" onClick={() => unblock(person)} disabled={busy} className="text-sm font-bold text-primary-700 disabled:opacity-40">Unblock</button>
          </div>
        ))}
      </Group>

      <Group title="Help and legal">
        <a href={`mailto:${OPERATOR.email}`} className={row}>
          <RowIcon name="help" />
          <span className="flex-1"><span className="block text-sm font-semibold">Contact us</span><span className="block text-xs text-slate-600">{OPERATOR.email}</span></span>
        </a>
        <LinkRow href="/privacy" icon="shield" label="Privacy policy" />
        <LinkRow href="/terms" icon="info" label="Terms of use" />
      </Group>

      <button type="button" onClick={() => { clearAuth(); router.push('/'); }} className="btn-secondary mt-6 w-full"><Icon name="logout" />Sign out</button>
      <Link href="/delete-account" className="mt-3 block py-3 text-center text-sm font-bold text-red-700 hover:underline">Delete account</Link>
    </Screen>
  );
}
