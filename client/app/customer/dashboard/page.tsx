'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';

interface Job {
  id: string;
  description: string;
  category: string;
  status: string;
  basePrice: number;
  extensionPrice?: number;
  finalPrice?: number;
  handyman?: {
    id: string;
    name: string;
    phone?: string;
  };
  createdAt: string;
}

export default function CustomerDashboard() {
  const router = useRouter();
  const { user, clearAuth, authReady } = useAuthStore();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [jobFilter, setJobFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!authReady) return;
    if (!user || user.role !== 'CUSTOMER') {
      router.push('/auth/login');
      return;
    }

    fetchJobs();
  }, [authReady, user, router]);

  const fetchJobs = async () => {
    try {
      const response = await api.get('/jobs');
      setJobs(response.data);
    } catch (error) {
      console.error('Failed to fetch jobs:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    clearAuth();
    router.push('/');
  };

  const visibleJobs = jobs.filter((job) => {
    const matchesStatus = jobFilter === 'ALL' ||
      (jobFilter === 'ACTIVE' && ['PENDING', 'ACCEPTED', 'IN_PROGRESS'].includes(job.status)) ||
      job.status === jobFilter;
    return matchesStatus && `${job.description} ${job.category} ${job.handyman?.name || ''}`
      .toLowerCase()
      .includes(search.toLowerCase());
  });

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  return (
    <main className="min-h-screen bg-[#f7f8fa]">
      <aside className="fixed inset-y-0 left-0 hidden w-[238px] flex-col border-r border-slate-200 bg-white px-5 py-6 md:flex">
        <Link href="/" className="flex items-center gap-3 px-2">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary-600 text-lg font-black text-white">H</div>
          <span className="text-xl font-black tracking-tight">Handy</span>
        </Link>
        <nav className="mt-10 space-y-1">
          {[
            ['Overview', '⌂', '/customer/dashboard'],
            ['My jobs', '▤', '/customer/dashboard'],
          ].map(([label, icon, href]) => (
            <Link key={label} href={href} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold ${label === 'Overview' ? 'bg-orange-50 text-primary-700' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'}`}>
              <span className="w-5 text-center">{icon}</span>{label}
            </Link>
          ))}
        </nav>
        <button onClick={handleLogout} className="mt-auto flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold text-slate-500 hover:bg-red-50 hover:text-red-600">
          <span className="w-5 text-center">↪</span>Log out
        </button>
      </aside>

      <div className="md:pl-[238px]">
        <header className="flex h-[76px] items-center justify-between border-b border-slate-200 bg-white px-5 md:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">Customer dashboard</p>
            <h1 className="mt-1 text-lg font-black">Overview</h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-full bg-slate-900 text-sm font-black text-white">{user?.name?.charAt(0) || 'C'}</div>
            <button onClick={handleLogout} className="text-sm font-bold text-slate-500 hover:text-red-600 md:hidden">Log out</button>
          </div>
        </header>

        <div className="mx-auto max-w-[1180px] px-5 py-8 md:px-8">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-slate-500">Good to see you</p>
              <h2 className="mt-1 text-3xl font-black tracking-tight">{user?.name || 'Customer'}</h2>
            </div>
            <Link href="/customer/create-job" className="rounded-xl bg-primary-600 px-5 py-3 text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(234,88,12,.18)]">
              + Create a job
            </Link>
          </div>

          <div className="mt-7 grid gap-4 sm:grid-cols-3">
            {[
              ['Active jobs', jobs.filter(j => ['PENDING', 'ACCEPTED', 'IN_PROGRESS'].includes(j.status)).length, 'bg-orange-50 text-primary-700'],
              ['Completed', jobs.filter(j => j.status === 'COMPLETED').length, 'bg-teal-50 text-teal-700'],
              ['Total requests', jobs.length, 'bg-blue-50 text-blue-700'],
            ].map(([label, value, styles]) => (
              <div key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className={`grid h-10 w-10 place-items-center rounded-xl ${styles}`}>▥</div>
                <p className="mt-5 text-3xl font-black">{value}</p>
                <p className="mt-1 text-sm font-bold text-slate-500">{label}</p>
              </div>
            ))}
          </div>

          <div id="jobs" className="mt-8 pb-20 md:pb-0">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-lg font-black">Recent jobs</h3>
              <div className="flex flex-wrap gap-2">
                <input
                  type="search"
                  aria-label="Search jobs"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search your jobs"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-primary-500 focus:outline-none"
                />
                <select
                  aria-label="Filter jobs by status"
                  value={jobFilter}
                  onChange={(event) => setJobFilter(event.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-bold focus:border-primary-500 focus:outline-none"
                >
                  <option value="ALL">All jobs</option>
                  <option value="ACTIVE">Active</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>
            </div>
            {jobs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-orange-50 text-xl">🛠</div>
                <p className="mt-4 font-extrabold">No jobs yet</p>
                <p className="mt-1 text-sm text-slate-500">Create your first request and find help nearby.</p>
                <Link href="/customer/create-job" className="mt-5 inline-block rounded-xl bg-primary-600 px-5 py-3 text-sm font-extrabold text-white">
                  Create a job
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {visibleJobs.map((job) => (
                  <div key={job.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate font-extrabold">{job.description}</h3>
                          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">{job.status.replace('_', ' ')}</span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
                          <span>{job.category.replace('_', ' ')}</span>
                          <span>${job.finalPrice || job.basePrice}</span>
                          {job.handyman && <span>{job.handyman.name}</span>}
                        </div>
                      </div>
                      <Link href={`/customer/job/${job.id}`} className="shrink-0 rounded-lg border border-slate-200 px-3 py-2 text-xs font-extrabold hover:border-primary-200 hover:text-primary-700">
                        View details
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {jobs.length > 0 && visibleJobs.length === 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">No jobs match your search or filter.</div>
            )}
          </div>
        </div>
      </div>
      <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-slate-200 bg-white/95 p-2 backdrop-blur md:hidden">
        <Link href="/customer/dashboard" className="rounded-lg py-2 text-center text-xs font-bold text-primary-700">⌂<span className="block">Overview</span></Link>
        <Link href="#jobs" className="rounded-lg py-2 text-center text-xs font-bold text-slate-600">▤<span className="block">My jobs</span></Link>
        <Link href="/customer/create-job" className="rounded-lg py-2 text-center text-xs font-bold text-slate-600">＋<span className="block">New request</span></Link>
      </nav>
    </main>
  );
}


