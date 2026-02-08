"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuthStore } from "@/lib/store";

export default function Home() {
  const router = useRouter();
  const { user } = useAuthStore();

  useEffect(() => {
    if (user) {
      if (user.role === "CUSTOMER") {
        router.push("/customer/dashboard");
      } else {
        router.push("/handyman/dashboard");
      }
    }
  }, [user, router]);

  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* Background motion video (MP4) */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <video
          className="h-full w-full object-cover"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          aria-hidden="true"
        >
          <source src="/landing-bg.mp4" type="video/mp4" />
        </video>

        {/* Overlays for readability */}
        <div className="absolute inset-0 bg-black/60" />
        <div className="absolute inset-0 bg-gradient-to-br from-black/30 via-transparent to-black/40" />
      </div>

      {/* Page content */}
      <div className="relative z-10">
        <div className="container mx-auto px-4 py-16">
          <div className="text-center text-white">
            <h1 className="text-5xl font-bold mb-4">
              Handy Man
            </h1>

            <p className="text-xl text-white/85 mb-12">
              Connect with skilled handymen in your area
            </p>

            <div className="flex gap-4 justify-center">
              <Link
                href="/auth/login"
                className="bg-primary-600 text-white px-8 py-3 rounded-lg font-semibold hover:bg-primary-700 transition"
              >
                Login
              </Link>

              <Link
                href="/auth/register"
                className="bg-white text-primary-700 px-8 py-3 rounded-lg font-semibold hover:bg-gray-100 transition border-2 border-white"
              >
                Sign Up
              </Link>
            </div>

            <div className="mt-16 grid md:grid-cols-3 gap-8 max-w-4xl mx-auto">
              <div className="bg-white/95 p-6 rounded-lg shadow-md text-gray-900">
                <h3 className="text-xl font-semibold mb-2">Quick Service</h3>
                <p className="text-gray-700">
                  Find and connect with handymen nearby in minutes
                </p>
              </div>

              <div className="bg-white/95 p-6 rounded-lg shadow-md text-gray-900">
                <h3 className="text-xl font-semibold mb-2">AI-Powered</h3>
                <p className="text-gray-700">
                  Smart categorization of your service requests
                </p>
              </div>

              <div className="bg-white/95 p-6 rounded-lg shadow-md text-gray-900">
                <h3 className="text-xl font-semibold mb-2">Real-Time</h3>
                <p className="text-gray-700">
                  Live tracking and instant communication
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
