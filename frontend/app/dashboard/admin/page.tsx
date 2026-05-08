"use client";

import { useQuery } from "@tanstack/react-query";
import { analyticsApi, billingApi } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  Users, Calendar, DollarSign, AlertTriangle,
  TrendingUp, Phone, Activity, Brain,
} from "lucide-react";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";

const COLORS = ["#ef4444", "#f97316", "#eab308", "#84cc16", "#22c55e"];

export default function AdminDashboard() {
  const { data: overview } = useQuery({
    queryKey: ["analytics-overview"],
    queryFn: () => analyticsApi.overview().then((r) => r.data),
    refetchInterval: 30000,
  });
  const { data: trends } = useQuery({
    queryKey: ["appointment-trends"],
    queryFn: () => analyticsApi.appointmentTrends(30).then((r) => r.data),
  });
  const { data: revenue } = useQuery({
    queryKey: ["revenue-summary"],
    queryFn: () => analyticsApi.revenueSummary(6).then((r) => r.data),
  });
  const { data: triage } = useQuery({
    queryKey: ["triage-distribution"],
    queryFn: () => analyticsApi.triageDistribution(7).then((r) => r.data),
  });
  const { data: risk } = useQuery({
    queryKey: ["risk-stratification"],
    queryFn: () => analyticsApi.riskStratification().then((r) => r.data),
  });
  const { data: calls } = useQuery({
    queryKey: ["calls-summary"],
    queryFn: () => analyticsApi.callsSummary(7).then((r) => r.data),
  });

  const stats = [
    {
      label: "Total Patients",
      value: overview?.total_patients?.toLocaleString() ?? "—",
      icon: Users,
      color: "blue",
      change: "+12%",
    },
    {
      label: "Today's Appointments",
      value: overview?.todays_appointments ?? "—",
      icon: Calendar,
      color: "indigo",
      change: "+3",
    },
    {
      label: "Pending Revenue",
      value: overview?.pending_revenue != null ? formatCurrency(overview.pending_revenue) : "—",
      icon: DollarSign,
      color: "emerald",
      change: "Needs collection",
    },
    {
      label: "High-Risk Patients",
      value: overview?.high_risk_patients ?? "—",
      icon: AlertTriangle,
      color: "red",
      change: "Needs attention",
    },
  ];

  const colorMap: Record<string, string> = {
    blue: "bg-blue-50 text-blue-600 border-blue-100",
    indigo: "bg-indigo-50 text-indigo-600 border-indigo-100",
    emerald: "bg-emerald-50 text-emerald-600 border-emerald-100",
    red: "bg-red-50 text-red-600 border-red-100",
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Operations Overview</h1>
        <p className="text-slate-500 text-sm mt-1">Real-time hospital operations intelligence</p>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="stat-card">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-slate-500 text-sm">{stat.label}</p>
                  <p className="text-3xl font-bold text-slate-900 mt-1">{stat.value}</p>
                  <p className="text-xs text-slate-400 mt-2">{stat.change}</p>
                </div>
                <div className={`p-3 rounded-xl border ${colorMap[stat.color]}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Appointment trends */}
        <div className="xl:col-span-2 bg-white rounded-xl border border-border p-6 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="font-semibold text-slate-900">Appointment Trends</h3>
              <p className="text-slate-400 text-xs mt-0.5">Last 30 days</p>
            </div>
            <TrendingUp className="w-4 h-4 text-slate-400" />
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={trends || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => v.slice(5)} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={{ borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "12px" }} />
              <Legend />
              <Line type="monotone" dataKey="total" stroke="#3b82f6" strokeWidth={2} dot={false} name="Total" />
              <Line type="monotone" dataKey="completed" stroke="#22c55e" strokeWidth={2} dot={false} name="Completed" />
              <Line type="monotone" dataKey="cancelled" stroke="#ef4444" strokeWidth={2} dot={false} name="Cancelled" />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Triage distribution */}
        <div className="bg-white rounded-xl border border-border p-6 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="font-semibold text-slate-900">Triage Distribution</h3>
              <p className="text-slate-400 text-xs mt-0.5">Last 7 days</p>
            </div>
            <Activity className="w-4 h-4 text-slate-400" />
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie
                data={triage || []}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={80}
                dataKey="count"
                nameKey="priority"
              >
                {(triage || []).map((_: unknown, index: number) => (
                  <Cell key={index} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ borderRadius: "10px", fontSize: "12px" }} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Revenue */}
        <div className="xl:col-span-2 bg-white rounded-xl border border-border p-6 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="font-semibold text-slate-900">Revenue Summary</h3>
              <p className="text-slate-400 text-xs mt-0.5">Last 6 months</p>
            </div>
            <DollarSign className="w-4 h-4 text-slate-400" />
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={revenue || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} />
              <Tooltip
                contentStyle={{ borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "12px" }}
                formatter={(v: number) => formatCurrency(v)}
              />
              <Legend />
              <Bar dataKey="billed" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Billed" />
              <Bar dataKey="collected" fill="#22c55e" radius={[4, 4, 0, 0]} name="Collected" />
              <Bar dataKey="insurance" fill="#8b5cf6" radius={[4, 4, 0, 0]} name="Insurance" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Quick stats */}
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-border p-5 shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2 bg-purple-50 rounded-lg">
                <Brain className="w-4 h-4 text-purple-600" />
              </div>
              <h3 className="font-semibold text-slate-900 text-sm">AI Activity</h3>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Calls this week</span>
                <span className="font-medium">{calls?.total_calls ?? 0}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">AI-scheduled appts</span>
                <span className="font-medium">{calls?.appointments_scheduled_via_call ?? 0}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Avg call duration</span>
                <span className="font-medium">{calls?.avg_duration_seconds ? `${Math.round(calls.avg_duration_seconds / 60)}m` : "—"}</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-border p-5 shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2 bg-red-50 rounded-lg">
                <AlertTriangle className="w-4 h-4 text-red-600" />
              </div>
              <h3 className="font-semibold text-slate-900 text-sm">Risk Stratification</h3>
            </div>
            <div className="space-y-2">
              {[
                { label: "Low risk", value: risk?.low_risk ?? 0, color: "bg-green-500" },
                { label: "Medium risk", value: risk?.medium_risk ?? 0, color: "bg-yellow-500" },
                { label: "High risk", value: risk?.high_risk ?? 0, color: "bg-red-500" },
              ].map((r) => {
                const total = risk?.total || 1;
                const pct = Math.round((r.value / total) * 100);
                return (
                  <div key={r.label}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-500">{r.label}</span>
                      <span className="font-medium">{r.value} ({pct}%)</span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full ${r.color} rounded-full`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
