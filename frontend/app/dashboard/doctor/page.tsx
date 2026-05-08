"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { doctorsApi, appointmentsApi, patientsApi } from "@/lib/api";
import { formatDate, STATUS_COLORS, cn } from "@/lib/utils";
import { useState } from "react";
import {
  Clock, CheckCircle2, AlertCircle, User, Calendar,
  Activity, ChevronRight, FileText, Stethoscope, Brain,
} from "lucide-react";
import toast from "react-hot-toast";

const STATUS_ORDER = ["checked_in", "confirmed", "scheduled", "in_progress", "completed"];

export default function DoctorDashboard() {
  const qc = useQueryClient();
  const [selectedPatient, setSelectedPatient] = useState<string | null>(null);

  const { data: dashboard, isLoading } = useQuery({
    queryKey: ["doctor-dashboard"],
    queryFn: () => doctorsApi.dashboard().then((r) => r.data),
    refetchInterval: 15000,
  });

  const { data: patientAnalytics } = useQuery({
    queryKey: ["patient-analytics", selectedPatient],
    queryFn: () => patientsApi.getAnalytics(selectedPatient!).then((r) => r.data),
    enabled: !!selectedPatient,
  });

  const { data: patientVitals } = useQuery({
    queryKey: ["patient-vitals", selectedPatient],
    queryFn: () => patientsApi.getVitals(selectedPatient!, 5).then((r) => r.data),
    enabled: !!selectedPatient,
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      appointmentsApi.update(id, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["doctor-dashboard"] });
      toast.success("Appointment status updated");
    },
  });

  if (isLoading) return <DashboardSkeleton />;

  const schedule = dashboard?.today_schedule || [];
  const stats = dashboard?.stats || {};
  const pendingQueue = schedule.filter((a: any) =>
    ["checked_in", "confirmed", "scheduled"].includes(a.status)
  );
  const inProgress = schedule.find((a: any) => a.status === "in_progress");

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Doctor Dashboard</h1>
          <p className="text-slate-500 text-sm mt-1">
            {new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
          </p>
        </div>
        <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 rounded-xl px-4 py-2">
          <Stethoscope className="w-4 h-4 text-blue-600" />
          <span className="text-blue-700 text-sm font-medium">{dashboard?.specialty}</span>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Today", value: stats.total_appointments_today ?? 0, icon: Calendar, color: "blue" },
          { label: "Completed", value: stats.completed_today ?? 0, icon: CheckCircle2, color: "green" },
          { label: "Pending", value: stats.pending_today ?? 0, icon: Clock, color: "yellow" },
          { label: "Total Patients", value: stats.total_patients ?? 0, icon: User, color: "purple" },
        ].map((s) => {
          const Icon = s.icon;
          const colorMap: Record<string, string> = {
            blue: "text-blue-600 bg-blue-50",
            green: "text-green-600 bg-green-50",
            yellow: "text-yellow-600 bg-yellow-50",
            purple: "text-purple-600 bg-purple-50",
          };
          return (
            <div key={s.label} className="stat-card">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-500 text-xs">{s.label}</p>
                  <p className="text-3xl font-bold text-slate-900 mt-1">{s.value}</p>
                </div>
                <div className={`p-3 rounded-xl ${colorMap[s.color]}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        {/* Patient queue */}
        <div className="xl:col-span-3 bg-white rounded-xl border border-border shadow-sm">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-slate-900">Today's Queue</h3>
              <p className="text-slate-400 text-xs mt-0.5">{schedule.length} appointments scheduled</p>
            </div>
            <div className="flex gap-2">
              {inProgress && (
                <div className="flex items-center gap-1.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-full px-3 py-1 text-xs font-medium">
                  <div className="w-1.5 h-1.5 bg-purple-500 rounded-full live-dot" />
                  In Progress
                </div>
              )}
            </div>
          </div>
          <div className="divide-y divide-slate-50">
            {schedule.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                <Calendar className="w-10 h-10 mb-3 opacity-40" />
                <p className="text-sm">No appointments today</p>
              </div>
            ) : (
              schedule.map((appt: any) => (
                <div
                  key={appt.id}
                  onClick={() => setSelectedPatient(appt.patient_id)}
                  className={cn(
                    "flex items-center gap-4 px-5 py-4 cursor-pointer hover:bg-slate-50 transition-colors",
                    selectedPatient === appt.patient_id && "bg-blue-50"
                  )}
                >
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-100 to-indigo-100 flex items-center justify-center flex-shrink-0">
                    <User className="w-5 h-5 text-blue-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        Patient #{appt.patient_id?.slice(-6).toUpperCase()}
                      </p>
                      <span className={cn("text-xs px-2 py-0.5 rounded-full font-medium", STATUS_COLORS[appt.status] || "bg-gray-100 text-gray-600")}>
                        {appt.status.replace("_", " ")}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">{appt.chief_complaint}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="text-xs font-medium text-slate-700">
                      {formatDate(appt.scheduled_at, "time")}
                    </span>
                    <span className="text-xs text-slate-400 capitalize">{appt.appointment_type}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {appt.status === "checked_in" && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          updateStatus.mutate({ id: appt.id, status: "in_progress" });
                        }}
                        className="px-3 py-1.5 bg-blue-600 text-white text-xs rounded-lg hover:bg-blue-700 transition font-medium"
                      >
                        Start
                      </button>
                    )}
                    {appt.status === "in_progress" && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          updateStatus.mutate({ id: appt.id, status: "completed" });
                        }}
                        className="px-3 py-1.5 bg-green-600 text-white text-xs rounded-lg hover:bg-green-700 transition font-medium"
                      >
                        Complete
                      </button>
                    )}
                    <ChevronRight className="w-4 h-4 text-slate-300" />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Patient detail panel */}
        <div className="xl:col-span-2 space-y-4">
          {selectedPatient ? (
            <>
              {/* Latest vitals */}
              <div className="bg-white rounded-xl border border-border p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-4">
                  <Activity className="w-4 h-4 text-rose-500" />
                  <h3 className="font-semibold text-slate-900 text-sm">Latest Vitals</h3>
                </div>
                {patientVitals && patientVitals[0] ? (
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: "Heart Rate", value: patientVitals[0].heart_rate, unit: "bpm", normal: [60, 100] },
                      { label: "SpO₂", value: patientVitals[0].oxygen_saturation, unit: "%", normal: [95, 100] },
                      { label: "Systolic BP", value: patientVitals[0].blood_pressure_systolic, unit: "mmHg", normal: [90, 140] },
                      { label: "Temperature", value: patientVitals[0].temperature, unit: "°C", normal: [36.1, 37.8] },
                    ].map((v) => {
                      const isNormal = v.value != null && v.value >= v.normal[0] && v.value <= v.normal[1];
                      return (
                        <div key={v.label} className={cn("p-3 rounded-lg border", isNormal ? "bg-green-50 border-green-100" : "bg-red-50 border-red-100")}>
                          <p className="text-xs text-slate-500">{v.label}</p>
                          <p className={cn("text-lg font-bold mt-0.5", isNormal ? "text-green-700" : "text-red-700")}>
                            {v.value ?? "—"}<span className="text-xs font-normal ml-1">{v.unit}</span>
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-slate-400 text-sm text-center py-4">No vitals recorded</p>
                )}
              </div>

              {/* Analytics */}
              <div className="bg-white rounded-xl border border-border p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-4">
                  <Brain className="w-4 h-4 text-purple-500" />
                  <h3 className="font-semibold text-slate-900 text-sm">AI Risk Assessment</h3>
                </div>
                {patientAnalytics ? (
                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-500">Risk Score</span>
                        <span className="font-semibold">{Math.round((patientAnalytics.risk_score || 0) * 100)}%</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={cn("h-full rounded-full transition-all",
                            (patientAnalytics.risk_score || 0) >= 0.7 ? "bg-red-500" :
                            (patientAnalytics.risk_score || 0) >= 0.3 ? "bg-yellow-500" : "bg-green-500"
                          )}
                          style={{ width: `${Math.round((patientAnalytics.risk_score || 0) * 100)}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">Chronic Conditions</span>
                      <span className="font-medium">{patientAnalytics.chronic_conditions_count}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">Completed Visits</span>
                      <span className="font-medium">{patientAnalytics.completed_appointments}</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-slate-400 text-sm text-center py-4">Loading...</p>
                )}
              </div>
            </>
          ) : (
            <div className="bg-white rounded-xl border border-border p-8 shadow-sm flex flex-col items-center text-slate-400">
              <User className="w-12 h-12 mb-3 opacity-30" />
              <p className="text-sm text-center">Select a patient from the queue to view their details</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-8 bg-slate-200 rounded w-64" />
      <div className="grid grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => <div key={i} className="h-28 bg-slate-200 rounded-xl" />)}
      </div>
      <div className="h-96 bg-slate-200 rounded-xl" />
    </div>
  );
}
