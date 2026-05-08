"use client";

import { useQuery } from "@tanstack/react-query";
import { analyticsApi } from "@/lib/api";
import { formatCurrency, cn } from "@/lib/utils";
import {
  BarChart, Bar, LineChart, Line, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Legend, PieChart, Pie, Cell, RadarChart, Radar, PolarGrid,
  PolarAngleAxis, PolarRadiusAxis,
} from "recharts";
import { TrendingUp, Users, Activity, DollarSign, Phone } from "lucide-react";

const COLORS = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6"];
const TRIAGE_COLORS: Record<string, string> = {
  immediate: "#dc2626", emergent: "#ea580c", urgent: "#d97706",
  less_urgent: "#65a30d", non_urgent: "#16a34a",
};

export default function AnalyticsPage() {
  const { data: overview } = useQuery({
    queryKey: ["analytics-overview"],
    queryFn: () => analyticsApi.overview().then((r) => r.data),
    refetchInterval: 60000,
  });
  const { data: trends7 } = useQuery({
    queryKey: ["trends-7"],
    queryFn: () => analyticsApi.appointmentTrends(7).then((r) => r.data),
  });
  const { data: trends30 } = useQuery({
    queryKey: ["trends-30"],
    queryFn: () => analyticsApi.appointmentTrends(30).then((r) => r.data),
  });
  const { data: revenue } = useQuery({
    queryKey: ["revenue-summary"],
    queryFn: () => analyticsApi.revenueSummary(12).then((r) => r.data),
  });
  const { data: triage } = useQuery({
    queryKey: ["triage-distribution"],
    queryFn: () => analyticsApi.triageDistribution(30).then((r) => r.data),
  });
  const { data: risk } = useQuery({
    queryKey: ["risk-stratification"],
    queryFn: () => analyticsApi.riskStratification().then((r) => r.data),
  });
  const { data: calls } = useQuery({
    queryKey: ["calls-summary"],
    queryFn: () => analyticsApi.callsSummary(30).then((r) => r.data),
  });

  const riskData = risk ? [
    { subject: "Low Risk", A: risk.low_risk, fullMark: risk.total },
    { subject: "Med Risk", A: risk.medium_risk, fullMark: risk.total },
    { subject: "High Risk", A: risk.high_risk, fullMark: risk.total },
  ] : [];

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Analytics & Intelligence</h1>
        <p className="text-slate-500 text-sm mt-1">Platform-wide operational insights</p>
      </div>

      {/* Top KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: "Total Patients", value: overview?.total_patients?.toLocaleString() ?? "—", icon: Users, color: "blue" },
          { label: "Today's Appts", value: overview?.todays_appointments ?? "—", icon: Activity, color: "indigo" },
          { label: "Total Calls (30d)", value: calls?.total_calls ?? "—", icon: Phone, color: "cyan" },
          { label: "Pending Revenue", value: overview?.pending_revenue != null ? formatCurrency(overview.pending_revenue) : "—", icon: DollarSign, color: "emerald" },
          { label: "High Risk Patients", value: overview?.high_risk_patients ?? "—", icon: TrendingUp, color: "red" },
        ].map((s) => {
          const Icon = s.icon;
          const colorMap: Record<string, string> = {
            blue: "text-blue-600 bg-blue-50", indigo: "text-indigo-600 bg-indigo-50",
            cyan: "text-cyan-600 bg-cyan-50", emerald: "text-emerald-600 bg-emerald-50",
            red: "text-red-600 bg-red-50",
          };
          return (
            <div key={s.label} className="stat-card">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-500 text-xs">{s.label}</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">{s.value}</p>
                </div>
                <div className={`p-2.5 rounded-xl ${colorMap[s.color]}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Row 1 */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white rounded-xl border border-border p-6 shadow-sm">
          <h3 className="font-semibold text-slate-900 mb-1">30-Day Appointment Trends</h3>
          <p className="text-slate-400 text-xs mb-5">Daily volume by completion status</p>
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={trends30 || []}>
              <defs>
                <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorCompleted" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22c55e" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v) => v?.slice(5)} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip contentStyle={{ borderRadius: "10px", fontSize: "11px" }} />
              <Legend />
              <Area type="monotone" dataKey="total" stroke="#3b82f6" fill="url(#colorTotal)" strokeWidth={2} name="Total" />
              <Area type="monotone" dataKey="completed" stroke="#22c55e" fill="url(#colorCompleted)" strokeWidth={2} name="Completed" />
              <Area type="monotone" dataKey="cancelled" stroke="#ef4444" fill="none" strokeWidth={1.5} strokeDasharray="4 4" name="Cancelled" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white rounded-xl border border-border p-6 shadow-sm">
          <h3 className="font-semibold text-slate-900 mb-1">Triage Distribution (30d)</h3>
          <p className="text-slate-400 text-xs mb-4">By priority level</p>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={triage || []} cx="50%" cy="50%" innerRadius={55} outerRadius={85} dataKey="count" nameKey="priority">
                {(triage || []).map((entry: any, i: number) => (
                  <Cell key={i} fill={TRIAGE_COLORS[entry.priority] || COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ borderRadius: "10px", fontSize: "11px" }} />
            </PieChart>
          </ResponsiveContainer>
          <div className="space-y-1.5 mt-2">
            {(triage || []).map((t: any) => (
              <div key={t.priority} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ background: TRIAGE_COLORS[t.priority] }} />
                  <span className="text-slate-600 capitalize">{t.priority.replace("_", " ")}</span>
                </div>
                <span className="font-semibold text-slate-800">{t.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2 */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-border p-6 shadow-sm">
          <h3 className="font-semibold text-slate-900 mb-1">Revenue (12 Months)</h3>
          <p className="text-slate-400 text-xs mb-5">Billed vs collected vs insurance coverage</p>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={revenue || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
              <Tooltip
                contentStyle={{ borderRadius: "10px", fontSize: "11px" }}
                formatter={(v: number) => formatCurrency(v)}
              />
              <Legend />
              <Bar dataKey="billed" fill="#3b82f6" radius={[3, 3, 0, 0]} name="Billed" />
              <Bar dataKey="collected" fill="#22c55e" radius={[3, 3, 0, 0]} name="Collected" />
              <Bar dataKey="insurance" fill="#8b5cf6" radius={[3, 3, 0, 0]} name="Insurance" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="grid grid-rows-2 gap-4">
          {/* Voice AI stats */}
          <div className="bg-white rounded-xl border border-border p-5 shadow-sm">
            <h3 className="font-semibold text-slate-900 text-sm mb-3">Voice AI Stats (30d)</h3>
            <div className="grid grid-cols-4 gap-3">
              {[
                { label: "Total Calls", value: calls?.total_calls ?? 0 },
                { label: "Completed", value: calls?.completed_calls ?? 0 },
                { label: "AI-Scheduled", value: calls?.appointments_scheduled_via_call ?? 0 },
                { label: "Avg Duration", value: calls?.avg_duration_seconds ? `${Math.round(calls.avg_duration_seconds / 60)}m` : "—" },
              ].map((c) => (
                <div key={c.label} className="bg-slate-50 rounded-lg p-3 text-center">
                  <p className="text-xl font-bold text-slate-900">{c.value}</p>
                  <p className="text-xs text-slate-400 mt-1">{c.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Risk stratification */}
          <div className="bg-white rounded-xl border border-border p-5 shadow-sm">
            <h3 className="font-semibold text-slate-900 text-sm mb-3">Patient Risk Stratification</h3>
            {risk && (
              <div className="space-y-2.5">
                {[
                  { label: "Low Risk", value: risk.low_risk, color: "bg-green-500", textColor: "text-green-700" },
                  { label: "Medium Risk", value: risk.medium_risk, color: "bg-yellow-500", textColor: "text-yellow-700" },
                  { label: "High Risk", value: risk.high_risk, color: "bg-red-500", textColor: "text-red-700" },
                ].map((r) => {
                  const pct = risk.total > 0 ? Math.round((r.value / risk.total) * 100) : 0;
                  return (
                    <div key={r.label}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className={cn("font-medium", r.textColor)}>{r.label}</span>
                        <span className="text-slate-600">{r.value} patients ({pct}%)</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className={cn("h-full rounded-full transition-all", r.color)} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Weekly comparison */}
      <div className="bg-white rounded-xl border border-border p-6 shadow-sm">
        <h3 className="font-semibold text-slate-900 mb-1">This Week — Daily Breakdown</h3>
        <p className="text-slate-400 text-xs mb-5">Appointment volume per day</p>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={trends7 || []}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => new Date(v).toLocaleDateString("en-US", { weekday: "short" })} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip contentStyle={{ borderRadius: "10px", fontSize: "11px" }} />
            <Legend />
            <Bar dataKey="completed" fill="#22c55e" radius={[4, 4, 0, 0]} name="Completed" stackId="a" />
            <Bar dataKey="no_show" fill="#f59e0b" radius={[0, 0, 0, 0]} name="No Show" stackId="a" />
            <Bar dataKey="cancelled" fill="#ef4444" radius={[4, 4, 0, 0]} name="Cancelled" stackId="a" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
