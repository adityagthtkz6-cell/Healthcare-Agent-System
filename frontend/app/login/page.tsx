"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authApi } from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import toast from "react-hot-toast";
import { Activity, Lock, Mail, Eye, EyeOff, Heart } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuthStore();
  const [form, setForm] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.email || !form.password) return toast.error("Please fill in all fields");
    setLoading(true);
    try {
      const res = await authApi.login(form.email, form.password);
      const data = res.data;
      login(
        { id: data.user_id, email: form.email, full_name: data.full_name, role: data.role },
        data.access_token,
        data.refresh_token
      );
      const roleRoutes: Record<string, string> = {
        doctor: "/dashboard/doctor",
        admin: "/dashboard/admin",
        receptionist: "/dashboard/receptionist",
        nurse: "/dashboard/triage",
        billing_staff: "/dashboard/billing",
        patient: "/dashboard/patient",
      };
      router.push(roleRoutes[data.role] || "/dashboard/admin");
      toast.success(`Welcome back, ${data.full_name}!`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Login failed. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900">
      {/* Left branding panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-12 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-600/20 to-indigo-600/10" />
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-16">
            <div className="w-10 h-10 rounded-xl bg-blue-500 flex items-center justify-center">
              <Heart className="w-5 h-5 text-white" />
            </div>
            <span className="text-white font-bold text-2xl tracking-tight">HealthOS</span>
          </div>
          <h1 className="text-5xl font-bold text-white leading-tight mb-6">
            AI-Powered<br />
            <span className="text-blue-400">Hospital Operations</span>
          </h1>
          <p className="text-slate-400 text-lg leading-relaxed max-w-md">
            Multi-agent AI orchestration for scheduling, triage, billing, voice calls, and medical knowledge retrieval — all in one platform.
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-2 gap-4">
          {[
            { icon: "🤖", title: "AI Receptionist", desc: "Voice-powered scheduling" },
            { icon: "🚨", title: "Smart Triage", desc: "ESI-based AI assessment" },
            { icon: "💊", title: "Medical RAG", desc: "Instant document search" },
            { icon: "💰", title: "Auto Billing", desc: "ICD-10 & CPT coding" },
          ].map((f) => (
            <div key={f.title} className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-xl p-4">
              <div className="text-2xl mb-2">{f.icon}</div>
              <div className="text-white font-medium text-sm">{f.title}</div>
              <div className="text-slate-400 text-xs mt-1">{f.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Right login form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-10 justify-center">
            <div className="w-10 h-10 rounded-xl bg-blue-500 flex items-center justify-center">
              <Heart className="w-5 h-5 text-white" />
            </div>
            <span className="text-white font-bold text-2xl">HealthOS</span>
          </div>

          <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-2xl p-8 shadow-2xl">
            <h2 className="text-2xl font-bold text-white mb-2">Welcome back</h2>
            <p className="text-slate-400 mb-8">Sign in to your HealthOS account</p>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="text-slate-300 text-sm font-medium block mb-2">Email address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="you@hospital.com"
                    className="w-full bg-white/10 border border-white/20 text-white placeholder-slate-500 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                    autoComplete="email"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-300 text-sm font-medium block mb-2">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="••••••••"
                    className="w-full bg-white/10 border border-white/20 text-white placeholder-slate-500 rounded-xl pl-10 pr-12 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-xl transition-all duration-200 flex items-center justify-center gap-2 shadow-lg shadow-blue-600/25"
              >
                {loading ? (
                  <>
                    <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Signing in…
                  </>
                ) : "Sign in"}
              </button>
            </form>

            <div className="mt-6 pt-6 border-t border-white/10">
              <p className="text-slate-400 text-xs text-center mb-3">Demo credentials</p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { role: "Admin", email: "admin@healthos.ai", pw: "Admin@123" },
                  { role: "Doctor", email: "doctor@healthos.ai", pw: "Doctor@123" },
                ].map((d) => (
                  <button
                    key={d.role}
                    type="button"
                    onClick={() => setForm({ email: d.email, password: d.pw })}
                    className="bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg p-2 text-left transition"
                  >
                    <div className="text-slate-300 text-xs font-medium">{d.role}</div>
                    <div className="text-slate-500 text-xs truncate">{d.email}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <p className="text-center text-slate-500 text-xs mt-6">
            HIPAA-compliant • AES-256 encryption • SOC 2 Type II ready
          </p>
        </div>
      </div>
    </div>
  );
}
