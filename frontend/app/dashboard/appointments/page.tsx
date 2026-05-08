"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { appointmentsApi, doctorsApi } from "@/lib/api";
import { formatDate, STATUS_COLORS, cn } from "@/lib/utils";
import { Calendar, Plus, X, Clock, User, Stethoscope, Loader2 } from "lucide-react";
import toast from "react-hot-toast";

export default function AppointmentsPage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    patient_id: "", doctor_id: "", scheduled_at: "",
    chief_complaint: "", appointment_type: "routine",
  });
  const [statusFilter, setStatusFilter] = useState("");

  const { data: appointments, isLoading } = useQuery({
    queryKey: ["appointments", statusFilter],
    queryFn: () => appointmentsApi.list(statusFilter ? { status: statusFilter } : {}).then((r) => r.data),
    refetchInterval: 20000,
  });

  const { data: doctors } = useQuery({
    queryKey: ["doctors"],
    queryFn: () => doctorsApi.list({}).then((r) => r.data),
  });

  const createMutation = useMutation({
    mutationFn: () => appointmentsApi.create({
      ...form,
      scheduled_at: new Date(form.scheduled_at).toISOString(),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["appointments"] });
      setShowForm(false);
      setForm({ patient_id: "", doctor_id: "", scheduled_at: "", chief_complaint: "", appointment_type: "routine" });
      toast.success("Appointment scheduled");
    },
    onError: (err: any) => toast.error(err?.response?.data?.detail || "Failed to schedule"),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      appointmentsApi.update(id, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["appointments"] });
      toast.success("Status updated");
    },
  });

  const statuses = ["", "scheduled", "confirmed", "checked_in", "in_progress", "completed", "cancelled"];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Appointments</h1>
          <p className="text-slate-500 text-sm mt-1">Schedule and manage patient appointments</p>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-blue-700 transition"
        >
          <Plus className="w-4 h-4" />
          New Appointment
        </button>
      </div>

      {/* New appointment modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-blue-600" />
                <h3 className="font-semibold text-slate-900">Schedule Appointment</h3>
              </div>
              <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="text-xs font-medium text-slate-600 block mb-1.5">Patient ID</label>
                <input
                  value={form.patient_id}
                  onChange={(e) => setForm({ ...form, patient_id: e.target.value })}
                  placeholder="Patient UUID"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 block mb-1.5">Doctor</label>
                <select
                  value={form.doctor_id}
                  onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  <option value="">Select doctor…</option>
                  {(doctors || []).map((d: any) => (
                    <option key={d.id} value={d.id}>{d.specialty} — {d.id.slice(-8)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 block mb-1.5">Date & Time</label>
                <input
                  type="datetime-local"
                  value={form.scheduled_at}
                  onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 block mb-1.5">Appointment Type</label>
                <select
                  value={form.appointment_type}
                  onChange={(e) => setForm({ ...form, appointment_type: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  {["routine", "follow_up", "in_person", "telemedicine", "emergency"].map((t) => (
                    <option key={t} value={t}>{t.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 block mb-1.5">Chief Complaint</label>
                <textarea
                  value={form.chief_complaint}
                  onChange={(e) => setForm({ ...form, chief_complaint: e.target.value })}
                  placeholder="Reason for visit…"
                  rows={2}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowForm(false)}
                  className="flex-1 border border-slate-200 text-slate-700 py-2.5 rounded-xl text-sm font-medium hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  onClick={() => createMutation.mutate()}
                  disabled={!form.patient_id || !form.doctor_id || !form.scheduled_at || !form.chief_complaint || createMutation.isPending}
                  className="flex-1 flex items-center justify-center gap-2 bg-blue-600 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition"
                >
                  {createMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />}
                  Schedule
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Status filters */}
      <div className="flex gap-2 flex-wrap">
        {statuses.map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-medium transition",
              statusFilter === s
                ? "bg-blue-600 text-white"
                : "bg-white text-slate-600 border border-slate-200 hover:border-blue-300"
            )}
          >
            {s === "" ? "All" : s.charAt(0).toUpperCase() + s.slice(1).replace("_", " ")}
          </button>
        ))}
      </div>

      {/* Appointment list */}
      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500">Date & Time</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500">Patient</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500">Doctor</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500">Type</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500">Status</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500">Chief Complaint</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {isLoading ? (
                <tr><td colSpan={7} className="text-center py-10 text-slate-400">Loading…</td></tr>
              ) : (appointments || []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-16">
                    <Calendar className="w-10 h-10 mx-auto mb-3 text-slate-200" />
                    <p className="text-slate-400 text-sm">No appointments found</p>
                  </td>
                </tr>
              ) : (
                (appointments || []).map((appt: any) => (
                  <tr key={appt.id} className="hover:bg-slate-50 transition">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <div>
                          <p className="text-xs font-semibold text-slate-800">{formatDate(appt.scheduled_at)}</p>
                          <p className="text-xs text-slate-400">{formatDate(appt.scheduled_at, "time")}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        <span className="text-xs font-mono text-slate-600">{appt.patient_id?.slice(-8)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <Stethoscope className="w-3.5 h-3.5 text-slate-400" />
                        <span className="text-xs font-mono text-slate-600">{appt.doctor_id?.slice(-8)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 capitalize">{appt.appointment_type?.replace("_", " ")}</td>
                    <td className="px-4 py-3.5">
                      <span className={cn("px-2.5 py-1 rounded-full text-xs font-medium", STATUS_COLORS[appt.status] || "bg-gray-100 text-gray-600")}>
                        {appt.status?.replace("_", " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 max-w-xs">
                      <p className="text-xs text-slate-600 truncate">{appt.chief_complaint}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex gap-1.5">
                        {appt.status === "scheduled" && (
                          <button
                            onClick={() => updateMutation.mutate({ id: appt.id, status: "confirmed" })}
                            className="text-xs bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-1 rounded-lg hover:bg-blue-100 transition"
                          >
                            Confirm
                          </button>
                        )}
                        {appt.status === "confirmed" && (
                          <button
                            onClick={() => updateMutation.mutate({ id: appt.id, status: "checked_in" })}
                            className="text-xs bg-indigo-50 text-indigo-700 border border-indigo-200 px-2.5 py-1 rounded-lg hover:bg-indigo-100 transition"
                          >
                            Check In
                          </button>
                        )}
                        {["scheduled", "confirmed"].includes(appt.status) && (
                          <button
                            onClick={() => updateMutation.mutate({ id: appt.id, status: "cancelled" })}
                            className="text-xs bg-red-50 text-red-700 border border-red-200 px-2.5 py-1 rounded-lg hover:bg-red-100 transition"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
