"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { patientsApi } from "@/lib/api";
import { cn, formatDate } from "@/lib/utils";
import {
  Search, User, AlertTriangle, Heart, Activity,
  ChevronRight, Pill, Stethoscope,
} from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from "recharts";

export default function PatientsPage() {
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const { data: patientList, isLoading } = useQuery({
    queryKey: ["patients", debouncedSearch],
    queryFn: () => patientsApi.list({ search: debouncedSearch || undefined, limit: 30 }).then((r) => r.data),
  });

  const { data: selectedPatient } = useQuery({
    queryKey: ["patient", selectedId],
    queryFn: () => patientsApi.get(selectedId!).then((r) => r.data),
    enabled: !!selectedId,
  });

  const { data: analytics } = useQuery({
    queryKey: ["patient-analytics", selectedId],
    queryFn: () => patientsApi.getAnalytics(selectedId!).then((r) => r.data),
    enabled: !!selectedId,
  });

  const { data: vitals } = useQuery({
    queryKey: ["patient-vitals", selectedId],
    queryFn: () => patientsApi.getVitals(selectedId!, 20).then((r) => r.data),
    enabled: !!selectedId,
  });

  const handleSearch = (val: string) => {
    setSearch(val);
    clearTimeout((window as any).__searchTimer);
    (window as any).__searchTimer = setTimeout(() => setDebouncedSearch(val), 400);
  };

  const patients = patientList?.patients || [];

  return (
    <div className="flex gap-6 h-[calc(100vh-160px)] animate-fade-in">
      {/* Left: patient list */}
      <div className="w-80 flex flex-col bg-white rounded-xl border border-border shadow-sm flex-shrink-0 overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-900 mb-3">Patients</h3>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="Search by MRN or name…"
              className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-slate-50">
          {isLoading ? (
            <div className="space-y-2 p-3">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="h-16 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : patients.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-slate-400">
              <User className="w-10 h-10 mb-3 opacity-30" />
              <p className="text-sm">No patients found</p>
            </div>
          ) : patients.map((p: any) => (
            <button
              key={p.id}
              onClick={() => setSelectedId(p.id)}
              className={cn(
                "w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-slate-50 transition",
                selectedId === p.id && "bg-blue-50 border-l-2 border-blue-600"
              )}
            >
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-100 to-indigo-100 flex items-center justify-center flex-shrink-0">
                <span className="text-blue-700 font-semibold text-sm">
                  {p.first_name?.charAt(0)}{p.last_name?.charAt(0)}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">
                  {p.first_name} {p.last_name}
                </p>
                <p className="text-xs text-slate-400 font-mono">{p.mrn}</p>
              </div>
              <div className="flex flex-col items-end gap-1">
                {p.risk_score >= 0.7 && (
                  <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                )}
                <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
              </div>
            </button>
          ))}
        </div>
        <div className="px-4 py-3 border-t border-slate-100 text-xs text-slate-400 text-center">
          {patientList?.total ?? 0} total patients
        </div>
      </div>

      {/* Right: patient detail */}
      <div className="flex-1 overflow-y-auto space-y-4">
        {!selectedId ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-400">
            <User className="w-14 h-14 mb-4 opacity-20" />
            <p className="text-lg font-medium">Select a patient</p>
            <p className="text-sm mt-1">Click a patient on the left to view details</p>
          </div>
        ) : selectedPatient ? (
          <>
            {/* Header card */}
            <div className="bg-white rounded-xl border border-border p-6 shadow-sm">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full bg-gradient-to-br from-blue-100 to-indigo-200 flex items-center justify-center">
                    <span className="text-blue-700 font-bold text-xl">
                      {selectedPatient.first_name?.charAt(0)}{selectedPatient.last_name?.charAt(0)}
                    </span>
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">
                      {selectedPatient.first_name} {selectedPatient.last_name}
                    </h2>
                    <p className="text-slate-500 text-sm font-mono mt-0.5">MRN: {selectedPatient.mrn}</p>
                    <div className="flex items-center gap-3 mt-2">
                      <span className="text-xs text-slate-500">DOB: {selectedPatient.date_of_birth}</span>
                      <span className="text-xs text-slate-500">Blood Type: {selectedPatient.blood_type}</span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <div className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-semibold border",
                    (selectedPatient.risk_score || 0) >= 0.7 ? "bg-red-50 text-red-700 border-red-200" :
                    (selectedPatient.risk_score || 0) >= 0.3 ? "bg-yellow-50 text-yellow-700 border-yellow-200" :
                    "bg-green-50 text-green-700 border-green-200"
                  )}>
                    Risk: {Math.round((selectedPatient.risk_score || 0) * 100)}%
                  </div>
                  {selectedPatient.insurance_provider && (
                    <span className="text-xs text-slate-500">{selectedPatient.insurance_provider}</span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Conditions & Medications */}
              <div className="bg-white rounded-xl border border-border p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-4">
                  <Stethoscope className="w-4 h-4 text-blue-500" />
                  <h3 className="font-semibold text-slate-900 text-sm">Medical History</h3>
                </div>
                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-medium text-slate-500 mb-2">Chronic Conditions</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(selectedPatient.chronic_conditions || []).length === 0 ? (
                        <span className="text-xs text-slate-400">None recorded</span>
                      ) : (selectedPatient.chronic_conditions || []).map((c: string) => (
                        <span key={c} className="bg-blue-50 text-blue-700 border border-blue-100 px-2.5 py-1 rounded-full text-xs">
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500 mb-2 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 text-red-500" />Allergies
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(selectedPatient.allergies || []).length === 0 ? (
                        <span className="text-xs text-slate-400">NKDA</span>
                      ) : (selectedPatient.allergies || []).map((a: string) => (
                        <span key={a} className="bg-red-50 text-red-700 border border-red-100 px-2.5 py-1 rounded-full text-xs">
                          {a}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500 mb-2 flex items-center gap-1">
                      <Pill className="w-3 h-3 text-purple-500" />Current Medications
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(selectedPatient.current_medications || []).length === 0 ? (
                        <span className="text-xs text-slate-400">None</span>
                      ) : (selectedPatient.current_medications || []).map((m: string) => (
                        <span key={m} className="bg-purple-50 text-purple-700 border border-purple-100 px-2.5 py-1 rounded-full text-xs">
                          {m}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Analytics summary */}
              <div className="bg-white rounded-xl border border-border p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-4">
                  <Activity className="w-4 h-4 text-rose-500" />
                  <h3 className="font-semibold text-slate-900 text-sm">Analytics</h3>
                </div>
                {analytics ? (
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">Completed Visits</span>
                      <span className="font-semibold">{analytics.completed_appointments}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">Chronic Conditions</span>
                      <span className="font-semibold">{analytics.chronic_conditions_count}</span>
                    </div>
                    <div>
                      <div className="flex justify-between text-sm mb-1.5">
                        <span className="text-slate-500">AI Risk Score</span>
                        <span className="font-semibold">{Math.round((analytics.risk_score || 0) * 100)}%</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={cn("h-full rounded-full",
                            analytics.risk_score >= 0.7 ? "bg-red-500" :
                            analytics.risk_score >= 0.3 ? "bg-yellow-500" : "bg-green-500"
                          )}
                          style={{ width: `${Math.round((analytics.risk_score || 0) * 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ) : <p className="text-sm text-slate-400">Loading analytics…</p>}
              </div>
            </div>

            {/* Vitals chart */}
            {vitals && vitals.length > 1 && (
              <div className="bg-white rounded-xl border border-border p-6 shadow-sm">
                <div className="flex items-center gap-2 mb-5">
                  <Heart className="w-4 h-4 text-rose-500" />
                  <h3 className="font-semibold text-slate-900 text-sm">Vitals Trend</h3>
                </div>
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={analytics?.vitals_trend || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip contentStyle={{ borderRadius: "10px", fontSize: "11px" }} />
                    <Line type="monotone" dataKey="heart_rate" stroke="#ef4444" strokeWidth={2} dot={false} name="Heart Rate" />
                    <Line type="monotone" dataKey="systolic_bp" stroke="#3b82f6" strokeWidth={2} dot={false} name="Systolic BP" />
                    <Line type="monotone" dataKey="oxygen_saturation" stroke="#22c55e" strokeWidth={2} dot={false} name="SpO₂" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
