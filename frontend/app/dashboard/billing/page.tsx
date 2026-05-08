"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { billingApi } from "@/lib/api";
import { formatCurrency, formatDate, INVOICE_STATUS_COLORS, cn } from "@/lib/utils";
import {
  DollarSign, Plus, FileText, CheckCircle2,
  Clock, AlertCircle, Brain, Loader2,
} from "lucide-react";
import toast from "react-hot-toast";

export default function BillingPage() {
  const qc = useQueryClient();
  const [showAutoForm, setShowAutoForm] = useState(false);
  const [autoForm, setAutoForm] = useState({
    patient_id: "",
    appointment_id: "",
    clinical_notes: "",
  });
  const [generatedInvoice, setGeneratedInvoice] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState("");

  const { data: invoices, isLoading } = useQuery({
    queryKey: ["invoices", statusFilter],
    queryFn: () => billingApi.listInvoices(statusFilter ? { status: statusFilter } : undefined).then((r) => r.data),
    refetchInterval: 30000,
  });

  const { data: analytics } = useQuery({
    queryKey: ["billing-analytics"],
    queryFn: () => billingApi.analytics().then((r) => r.data),
    refetchInterval: 60000,
  });

  const DUMMY_UUID = "00000000-0000-0000-0000-000000000000";
  const isUUID = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
  const autoGenerateMutation = useMutation({
    mutationFn: () => billingApi.autoGenerate({
      patient_id: isUUID(autoForm.patient_id) ? autoForm.patient_id : DUMMY_UUID,
      appointment_id: isUUID(autoForm.appointment_id) ? autoForm.appointment_id : DUMMY_UUID,
      clinical_notes: autoForm.clinical_notes,
    }),
    onSuccess: (res) => {
      setGeneratedInvoice(res.data);
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["billing-analytics"] });
      toast.success(`Invoice ${res.data.invoice_number} generated successfully`);
    },
    onError: () => toast.error("Auto-billing failed. Please check the clinical notes."),
  });

  const updateInvoiceMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => billingApi.updateInvoice(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invoices"] });
      toast.success("Invoice updated");
    },
  });

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Billing & Revenue</h1>
          <p className="text-slate-500 text-sm mt-1">AI-powered ICD-10 & CPT coding automation</p>
        </div>
        <button
          onClick={() => setShowAutoForm(!showAutoForm)}
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-blue-700 transition"
        >
          <Brain className="w-4 h-4" />
          AI Auto-Bill
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Billed", value: formatCurrency(analytics?.total_billed ?? 0), icon: DollarSign, color: "blue" },
          { label: "Total Collected", value: formatCurrency(analytics?.total_collected ?? 0), icon: CheckCircle2, color: "green" },
          { label: "Outstanding", value: formatCurrency(analytics?.outstanding ?? 0), icon: Clock, color: "amber" },
          { label: "Collection Rate", value: `${(analytics?.collection_rate ?? 0).toFixed(1)}%`, icon: AlertCircle, color: analytics?.collection_rate >= 80 ? "green" : "red" },
        ].map((s) => {
          const Icon = s.icon;
          const colorMap: Record<string, string> = {
            blue: "text-blue-600 bg-blue-50",
            green: "text-green-600 bg-green-50",
            amber: "text-amber-600 bg-amber-50",
            red: "text-red-600 bg-red-50",
          };
          return (
            <div key={s.label} className="stat-card">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-500 text-xs">{s.label}</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">{s.value}</p>
                </div>
                <div className={`p-3 rounded-xl ${colorMap[s.color]}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Auto-billing form */}
        {showAutoForm && (
          <div className="xl:col-span-1 bg-white rounded-xl border border-border shadow-sm">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
              <Brain className="w-4 h-4 text-blue-600" />
              <h3 className="font-semibold text-slate-900 text-sm">AI Auto-Billing</h3>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs font-medium text-slate-600 block mb-1.5">Patient ID</label>
                <input
                  value={autoForm.patient_id}
                  onChange={(e) => setAutoForm({ ...autoForm, patient_id: e.target.value })}
                  placeholder="Patient UUID"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 block mb-1.5">Appointment ID</label>
                <input
                  value={autoForm.appointment_id}
                  onChange={(e) => setAutoForm({ ...autoForm, appointment_id: e.target.value })}
                  placeholder="Appointment UUID"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 block mb-1.5">Clinical Notes</label>
                <textarea
                  value={autoForm.clinical_notes}
                  onChange={(e) => setAutoForm({ ...autoForm, clinical_notes: e.target.value })}
                  placeholder="Paste clinical notes, SOAP note, or discharge summary..."
                  rows={6}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              </div>
              <button
                onClick={() => autoGenerateMutation.mutate()}
                disabled={!autoForm.patient_id || !autoForm.clinical_notes || autoGenerateMutation.isPending}
                className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white py-2.5 rounded-lg text-sm font-medium transition"
              >
                {autoGenerateMutation.isPending ? (
                  <><Loader2 className="w-4 h-4 animate-spin" />Extracting Codes…</>
                ) : (
                  <><Brain className="w-4 h-4" />Generate Invoice</>
                )}
              </button>

              {generatedInvoice && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4 mt-2">
                  <div className="flex items-center gap-2 mb-3">
                    <CheckCircle2 className="w-4 h-4 text-green-600" />
                    <span className="text-sm font-semibold text-green-800">{generatedInvoice.invoice_number}</span>
                  </div>
                  <div className="space-y-1.5 text-xs text-slate-600">
                    <div className="flex justify-between">
                      <span>Diagnosis Codes</span>
                      <span className="font-medium">{generatedInvoice.diagnosis_codes?.length ?? 0} codes</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Procedure Codes</span>
                      <span className="font-medium">{generatedInvoice.procedure_codes?.length ?? 0} codes</span>
                    </div>
                    <div className="flex justify-between font-semibold text-sm mt-2 pt-2 border-t border-green-200">
                      <span>Total Billed</span>
                      <span className="text-green-800">{formatCurrency(generatedInvoice.total_amount ?? 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Patient Owes</span>
                      <span className="text-slate-800 font-medium">{formatCurrency(generatedInvoice.patient_responsibility ?? 0)}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Invoice list */}
        <div className={cn("bg-white rounded-xl border border-border shadow-sm", showAutoForm ? "xl:col-span-2" : "xl:col-span-3")}>
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Invoices</h3>
            <div className="flex gap-2">
              {["", "pending", "paid", "partially_paid", "denied"].map((s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-medium transition",
                    statusFilter === s
                      ? "bg-blue-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  )}
                >
                  {s === "" ? "All" : s.charAt(0).toUpperCase() + s.slice(1).replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-slate-500">Invoice #</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500">Patient</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500">Total</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500">Patient Owes</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500">Date</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {isLoading ? (
                  <tr><td colSpan={7} className="text-center py-8 text-slate-400">Loading…</td></tr>
                ) : (invoices || []).length === 0 ? (
                  <tr><td colSpan={7} className="text-center py-12 text-slate-400">No invoices found</td></tr>
                ) : (
                  (invoices || []).map((inv: any) => (
                    <tr key={inv.id} className="hover:bg-slate-50 transition">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <FileText className="w-3.5 h-3.5 text-slate-400" />
                          <span className="font-mono text-xs font-semibold text-slate-700">{inv.invoice_number}</span>
                          {inv.ai_coded && (
                            <span className="bg-purple-50 text-purple-700 text-xs px-1.5 py-0.5 rounded border border-purple-100">AI</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 font-mono">{inv.patient_id?.slice(-8)}</td>
                      <td className="px-4 py-3.5 font-semibold text-slate-900">{formatCurrency(inv.total_amount)}</td>
                      <td className="px-4 py-3.5 text-slate-700">{formatCurrency(inv.patient_responsibility)}</td>
                      <td className="px-4 py-3.5">
                        <span className={cn("px-2.5 py-1 rounded-full text-xs font-medium", INVOICE_STATUS_COLORS[inv.status] || "bg-gray-100 text-gray-600")}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500">{formatDate(inv.created_at)}</td>
                      <td className="px-4 py-3.5">
                        {inv.status === "pending" && (
                          <button
                            onClick={() => updateInvoiceMutation.mutate({ id: inv.id, data: { status: "paid", amount_paid: inv.total_amount } })}
                            className="text-xs bg-green-50 text-green-700 border border-green-200 px-3 py-1 rounded-lg hover:bg-green-100 transition font-medium"
                          >
                            Mark Paid
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
