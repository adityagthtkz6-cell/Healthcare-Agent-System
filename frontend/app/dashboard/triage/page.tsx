"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { triageApi, patientsApi } from "@/lib/api";
import { TRIAGE_COLORS, formatDate, cn } from "@/lib/utils";
import {
  AlertTriangle, Brain, Plus, X, Activity,
  Thermometer, Heart, Wind, Droplets, Loader2,
} from "lucide-react";
import toast from "react-hot-toast";

const PRIORITY_LABELS: Record<string, string> = {
  immediate: "ESI-1 IMMEDIATE",
  emergent: "ESI-2 EMERGENT",
  urgent: "ESI-3 URGENT",
  less_urgent: "ESI-4 LESS URGENT",
  non_urgent: "ESI-5 NON-URGENT",
};

const COMMON_SYMPTOMS = [
  "Chest pain", "Shortness of breath", "Fever", "Nausea", "Vomiting",
  "Headache", "Dizziness", "Abdominal pain", "Back pain", "Fatigue",
  "Cough", "Sore throat", "Joint pain", "Rash", "Swelling",
];

export default function TriagePage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    patient_id: "",
    chief_complaint: "",
    symptoms: [] as string[],
    pain_score: 0,
    vital_signs: {
      heart_rate: "",
      blood_pressure_systolic: "",
      blood_pressure_diastolic: "",
      temperature: "",
      oxygen_saturation: "",
      respiratory_rate: "",
    },
  });
  const [result, setResult] = useState<any>(null);

  const { data: recentTriages, isLoading } = useQuery({
    queryKey: ["triage-list"],
    queryFn: () => triageApi.list({ limit: 20 }).then((r) => r.data),
    refetchInterval: 20000,
  });

  const triageMutation = useMutation({
    mutationFn: async () => {
      let patientId = form.patient_id.trim();
      if (patientId && !patientId.includes("-")) {
        try {
          const res = await patientsApi.list({ search: patientId, limit: 1 });
          const patients = res.data?.patients || res.data || [];
          if (patients.length > 0) patientId = patients[0].id;
        } catch {}
      }
      if (!patientId) patientId = "00000000-0000-0000-0000-000000000000";
      return triageApi.create({
        patient_id: patientId,
        chief_complaint: form.chief_complaint,
        symptoms: form.symptoms,
        pain_score: form.pain_score,
        vital_signs: Object.fromEntries(
          Object.entries(form.vital_signs)
            .filter(([, v]) => v !== "")
            .map(([k, v]) => [k, parseFloat(v as string)])
        ),
      });
    },
    onSuccess: (res) => {
      setResult(res.data);
      qc.invalidateQueries({ queryKey: ["triage-list"] });
      if (res.data.priority === "immediate" || res.data.priority === "emergent") {
        toast.error(`⚠️ ${PRIORITY_LABELS[res.data.priority]} — Immediate attention required!`);
      } else {
        toast.success("Triage assessment completed");
      }
    },
    onError: () => toast.error("Triage assessment failed"),
  });

  const toggleSymptom = (s: string) => {
    setForm((f) => ({
      ...f,
      symptoms: f.symptoms.includes(s) ? f.symptoms.filter((x) => x !== s) : [...f.symptoms, s],
    }));
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Patient Triage</h1>
          <p className="text-slate-500 text-sm mt-1">AI-powered ESI triage with LangGraph</p>
        </div>
        <button
          onClick={() => { setShowForm(true); setResult(null); }}
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-blue-700 transition"
        >
          <Plus className="w-4 h-4" />
          New Assessment
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        {/* Form */}
        {showForm && (
          <div className="xl:col-span-3 bg-white rounded-xl border border-border shadow-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Brain className="w-5 h-5 text-blue-600" />
                <h3 className="font-semibold text-slate-900">AI Triage Assessment</h3>
              </div>
              <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-5">
              <div>
                <label className="text-sm font-medium text-slate-700 block mb-1.5">Patient ID / MRN</label>
                <input
                  value={form.patient_id}
                  onChange={(e) => setForm({ ...form, patient_id: e.target.value })}
                  placeholder="Enter patient ID or MRN"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700 block mb-1.5">Chief Complaint</label>
                <textarea
                  value={form.chief_complaint}
                  onChange={(e) => setForm({ ...form, chief_complaint: e.target.value })}
                  placeholder="Describe the primary reason for visit..."
                  rows={2}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              </div>

              {/* Symptoms */}
              <div>
                <label className="text-sm font-medium text-slate-700 block mb-2">Symptoms</label>
                <div className="flex flex-wrap gap-2">
                  {COMMON_SYMPTOMS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleSymptom(s)}
                      className={cn(
                        "px-3 py-1.5 rounded-full text-xs font-medium border transition",
                        form.symptoms.includes(s)
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-white text-slate-600 border-slate-200 hover:border-blue-300"
                      )}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Pain scale */}
              <div>
                <label className="text-sm font-medium text-slate-700 block mb-2">
                  Pain Score: <span className="text-blue-600 font-bold">{form.pain_score}/10</span>
                </label>
                <input
                  type="range"
                  min={0} max={10}
                  value={form.pain_score}
                  onChange={(e) => setForm({ ...form, pain_score: parseInt(e.target.value) })}
                  className="w-full accent-blue-600"
                />
                <div className="flex justify-between text-xs text-slate-400 mt-1">
                  <span>No pain</span>
                  <span>Worst possible</span>
                </div>
              </div>

              {/* Vitals */}
              <div>
                <label className="text-sm font-medium text-slate-700 block mb-3">Vital Signs</label>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { key: "heart_rate", label: "Heart Rate", unit: "bpm", icon: Heart },
                    { key: "oxygen_saturation", label: "SpO₂", unit: "%", icon: Droplets },
                    { key: "blood_pressure_systolic", label: "Systolic BP", unit: "mmHg", icon: Activity },
                    { key: "blood_pressure_diastolic", label: "Diastolic BP", unit: "mmHg", icon: Activity },
                    { key: "temperature", label: "Temperature", unit: "°C", icon: Thermometer },
                    { key: "respiratory_rate", label: "Resp. Rate", unit: "/min", icon: Wind },
                  ].map(({ key, label, unit, icon: Icon }) => (
                    <div key={key}>
                      <label className="text-xs text-slate-500 flex items-center gap-1 mb-1">
                        <Icon className="w-3 h-3" />{label} ({unit})
                      </label>
                      <input
                        type="number"
                        value={form.vital_signs[key as keyof typeof form.vital_signs]}
                        onChange={(e) =>
                          setForm({ ...form, vital_signs: { ...form.vital_signs, [key]: e.target.value } })
                        }
                        placeholder="—"
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <button
                onClick={() => triageMutation.mutate()}
                disabled={!form.chief_complaint || triageMutation.isPending}
                className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-xl transition"
              >
                {triageMutation.isPending ? (
                  <><Loader2 className="w-4 h-4 animate-spin" />Running AI Assessment…</>
                ) : (
                  <><Brain className="w-4 h-4" />Run AI Triage</>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Result */}
        {result && (
          <div className={cn(
            "xl:col-span-2 rounded-xl border-2 p-6 shadow-md",
            result.priority === "immediate" ? "border-red-400 bg-red-50" :
            result.priority === "emergent" ? "border-orange-400 bg-orange-50" :
            result.priority === "urgent" ? "border-yellow-400 bg-yellow-50" :
            "border-green-400 bg-green-50"
          )}>
            <div className="flex items-center gap-3 mb-4">
              <AlertTriangle className={cn("w-6 h-6",
                result.priority === "immediate" || result.priority === "emergent" ? "text-red-600" : "text-yellow-600"
              )} />
              <div>
                <h3 className="font-bold text-lg text-slate-900">{PRIORITY_LABELS[result.priority]}</h3>
                <p className="text-sm text-slate-600">Recommended: {result.recommended_specialty}</p>
              </div>
            </div>

            {result.red_flags?.length > 0 && (
              <div className="bg-red-100 border border-red-200 rounded-lg p-3 mb-4">
                <p className="text-xs font-semibold text-red-800 mb-1.5">⚠️ Red Flags Detected</p>
                <ul className="space-y-0.5">
                  {result.red_flags.map((flag: string) => (
                    <li key={flag} className="text-xs text-red-700">• {flag}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="bg-white/70 rounded-lg p-4">
              <p className="text-xs font-semibold text-slate-700 mb-2">AI Clinical Reasoning</p>
              <p className="text-xs text-slate-600 leading-relaxed">{result.ai_reasoning || result.disposition}</p>
            </div>

            <div className="mt-4 flex justify-between text-sm">
              <span className="text-slate-500">ESI Level</span>
              <span className="font-bold text-slate-900">Level {result.esi_level}</span>
            </div>
          </div>
        )}

        {/* Recent assessments */}
        <div className={cn("xl:col-span-2 bg-white rounded-xl border border-border shadow-sm", showForm ? "" : "xl:col-span-5")}>
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="font-semibold text-slate-900">Recent Assessments</h3>
            <p className="text-slate-400 text-xs mt-0.5">Latest triage queue</p>
          </div>
          <div className="divide-y divide-slate-50">
            {isLoading ? (
              <div className="py-8 text-center text-slate-400 text-sm">Loading…</div>
            ) : (recentTriages || []).length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-sm">No assessments yet</div>
            ) : (
              (recentTriages || []).map((t: any) => (
                <div key={t.id} className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50 transition">
                  <div className={cn("px-2.5 py-1 rounded-full text-xs font-bold border", TRIAGE_COLORS[t.priority] || "bg-gray-100 text-gray-600")}>
                    ESI-{t.esi_level}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{t.chief_complaint}</p>
                    <p className="text-xs text-slate-400">{formatDate(t.assessed_at, "long")}</p>
                  </div>
                  {t.red_flags?.length > 0 && (
                    <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0" />
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
