"use client";

import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";

export default function LoginPage() {
  const router = useRouter();
  const { setAuth } = useAuthStore();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await api.post("/auth/login", formData);
      setAuth(response.data.user, response.data.token);

      if (response.data.user.role === "CUSTOMER") {
        router.push("/customer/dashboard");
      } else {
        router.push("/handyman/dashboard");
      }
    } catch (err: any) {
      setError(err.response?.data?.error || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* Background image */}
      <Image
        src="/login-bg.jpg"
        alt="Background"
        fill
        priority
        className="object-cover -z-10"
      />

      {/* Dark overlay */}
      <div className="absolute inset-0 bg-black/60 -z-10" />

      {/* Top bar */}
      <header className="relative z-10">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-6">
          <div className="text-white font-extrabold text-xl tracking-wide">
            Handy Man
          </div>

          <div className="text-white/90 text-sm">
            Home repair and maintenance
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="relative z-10 mx-auto grid max-w-6xl items-center gap-10 px-4 pb-12 pt-4 md:grid-cols-2 md:pt-10">
        {/* LEFT */}
        <section className="text-white">
          <h1 className="text-4xl font-extrabold leading-tight md:text-5xl">
            Expertise You Can Trust
          </h1>

          <p className="mt-4 max-w-lg text-white/85 text-base md:text-lg">
            Connect with skilled handymen for repairs, installations, and home
            maintenance—fast, affordable, and reliable.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <span className="rounded-full bg-white/15 px-4 py-2 text-sm text-white/90">
              Skilled Service Providers
            </span>
            <span className="rounded-full bg-white/15 px-4 py-2 text-sm text-white/90">
              Quick Booking
            </span>
            <span className="rounded-full bg-white/15 px-4 py-2 text-sm text-white/90">
              Real-Time Updates
            </span>
          </div>
        </section>

        {/* RIGHT */}
        <section className="md:flex md:justify-end">
          <div className="w-full max-w-md rounded-xl bg-primary-600 p-6 shadow-2xl md:p-8 border border-white/15">
            <div className="text-center">
              <h2 className="text-2xl font-extrabold text-white">LOGIN</h2>
              <p className="mt-1 text-sm text-white/90">
                Please fill in your details below
              </p>
            </div>

            {error && (
              <div className="mt-5 rounded-lg bg-white/15 border border-white/25 px-4 py-3 text-sm text-white">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-white/95 mb-1"
                >
                  Email
                </label>
                <input
                  type="email"
                  id="email"
                  required
                  value={formData.email}
                  onChange={(e) =>
                    setFormData({ ...formData, email: e.target.value })
                  }
                  className="w-full rounded-md border border-white/40 bg-white px-4 py-3 text-gray-900 outline-none focus:ring-2 focus:ring-white/70 focus:border-white"
                  placeholder="Your Email"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-white/95 mb-1"
                >
                  Password
                </label>
                <input
                  type="password"
                  id="password"
                  required
                  value={formData.password}
                  onChange={(e) =>
                    setFormData({ ...formData, password: e.target.value })
                  }
                  className="w-full rounded-md border border-white/40 bg-white px-4 py-3 text-gray-900 outline-none focus:ring-2 focus:ring-white/70 focus:border-white"
                  placeholder="Your Password"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-md bg-gray-900 py-3 font-semibold text-white hover:bg-black transition disabled:opacity-60"
              >
                {loading ? "Logging in..." : "Login"}
              </button>
            </form>

            <p className="mt-5 text-center text-sm text-white/90">
              <Link href="/auth/forgot-password" className="underline">Forgot your password?</Link>
            </p>
            <p className="mt-5 text-center text-sm text-white/90">
              Don&apos;t have an account?{" "}
              <Link href="/auth/register" className="underline font-semibold">
                Sign up
              </Link>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
