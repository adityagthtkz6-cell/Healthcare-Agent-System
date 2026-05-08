"use client";

import { useState, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { voiceApi } from "@/lib/api";
import { formatDate, formatDuration, cn } from "@/lib/utils";
import {
  Phone, PhoneCall, PhoneOff, Mic, MicOff,
  PhoneIncoming, PhoneOutgoing, Clock, User,
  Calendar, Brain, Loader2, Volume2,
} from "lucide-react";
import toast from "react-hot-toast";

export default function VoicePage() {
  const [outboundForm, setOutboundForm] = useState({
    patient_phone: "", patient_name: "", patient_id: "",
    call_purpose: "appointment_reminder",
  });
  const [activeCall, setActiveCall] = useState<any>(null);

  const { data: callsData, isLoading } = useQuery({
    queryKey: ["voice-calls"],
    queryFn: () => voiceApi.listCalls(20).then((r) => r.data),
    refetchInterval: 15000,
  });

  const outboundMutation = useMutation({
    mutationFn: () => voiceApi.outboundCall(outboundForm),
    onSuccess: (res) => {
      setActiveCall(res.data);
      toast.success(`Outbound call initiated to ${outboundForm.patient_phone}`);
      setOutboundForm({ patient_phone: "", patient_name: "", patient_id: "", call_purpose: "appointment_reminder" });
    },
    onError: (err: any) => toast.error(err?.response?.data?.detail || "Call failed"),
  });

  const vapiRef = useRef<any>(null);
  const [webCallActive, setWebCallActive] = useState(false);

  const startWebCall = async () => {
    try {
      const Vapi = (await import("@vapi-ai/web")).default;
      const publicKey = process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY;
      const assistantId = process.env.NEXT_PUBLIC_VAPI_ASSISTANT_ID || "ec254347-c644-4ccd-b933-a2b66e1bdae6";
      if (!publicKey) { toast.error("VAPI public key not configured"); return; }
      const vapi = new Vapi(publicKey);
      vapiRef.current = vapi;
      vapi.on("call-end", () => { setWebCallActive(false); toast("Call ended"); });
      vapi.on("error", (e: any) => { toast.error("Call error: " + (e?.message || "unknown")); setWebCallActive(false); });
      await vapi.start(assistantId);
      setWebCallActive(true);
      toast.success("Web voice session started — speak now!");
    } catch (e: any) {
      toast.error("Failed to start call: " + (e?.message || "unknown"));
    }
  };

  const stopWebCall = () => {
    vapiRef.current?.stop();
    setWebCallActive(false);
  };

  const calls = callsData?.calls || [];

  const CALL_PURPOSES = [
    { value: "appointment_reminder", label: "Appointment Reminder" },
    { value: "appointment_confirmation", label: "Appointment Confirmation" },
    { value: "follow_up", label: "Post-Visit Follow-up" },
    { value: "lab_results", label: "Lab Results Notification" },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Voice AI</h1>
          <p className="text-slate-500 text-sm mt-1">
            VAPI-powered inbound/outbound calls with Deepgram transcription
          </p>
        </div>
        <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-xl px-4 py-2">
          <div className="w-2 h-2 bg-green-500 rounded-full live-dot" />
          <span className="text-green-700 text-sm font-medium">AI Receptionist Active</span>
        </div>
      </div>

      {/* Active call banner */}
      {activeCall && (
        <div className="bg-green-50 border-2 border-green-300 rounded-xl p-5 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
              <Phone className="w-6 h-6 text-green-600 animate-pulse" />
            </div>
            <div>
              <h3 className="font-semibold text-green-900">Call In Progress</h3>
              <p className="text-green-700 text-sm">Call ID: {activeCall.call_id || activeCall.id || "—"}</p>
              <p className="text-green-600 text-xs mt-0.5">Powered by VAPI + Deepgram Nova-2 Medical</p>
            </div>
          </div>
          <button
            onClick={() => setActiveCall(null)}
            className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-red-700 transition"
          >
            <PhoneOff className="w-4 h-4" />
            End Call
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Outbound call form */}
        <div className="bg-white rounded-xl border border-border shadow-sm">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
            <PhoneOutgoing className="w-4 h-4 text-blue-600" />
            <h3 className="font-semibold text-slate-900 text-sm">Outbound Call</h3>
          </div>
          <div className="p-5 space-y-4">
            <div>
              <label className="text-xs font-medium text-slate-600 block mb-1.5">Patient Phone</label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  value={outboundForm.patient_phone}
                  onChange={(e) => setOutboundForm({ ...outboundForm, patient_phone: e.target.value })}
                  placeholder="+1 (555) 000-0000"
                  className="w-full border border-slate-200 rounded-lg pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600 block mb-1.5">Patient Name</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  value={outboundForm.patient_name}
                  onChange={(e) => setOutboundForm({ ...outboundForm, patient_name: e.target.value })}
                  placeholder="Full name"
                  className="w-full border border-slate-200 rounded-lg pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600 block mb-1.5">Call Purpose</label>
              <select
                value={outboundForm.call_purpose}
                onChange={(e) => setOutboundForm({ ...outboundForm, call_purpose: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                {CALL_PURPOSES.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </div>
            <button
              onClick={() => outboundMutation.mutate()}
              disabled={!outboundForm.patient_phone || !outboundForm.patient_name || outboundMutation.isPending}
              className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white py-2.5 rounded-xl text-sm font-semibold transition"
            >
              {outboundMutation.isPending ? (
                <><Loader2 className="w-4 h-4 animate-spin" />Initiating…</>
              ) : (
                <><PhoneCall className="w-4 h-4" />Start Outbound Call</>
              )}
            </button>
          </div>

          {/* Web call */}
          <div className="px-5 pb-5">
            <div className="border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-500 mb-3">Or start an in-browser voice session</p>
              <button
                onClick={webCallActive ? stopWebCall : startWebCall}
                className={`w-full flex items-center justify-center gap-2 border py-2.5 rounded-xl text-sm font-medium transition ${webCallActive ? "border-red-300 bg-red-50 text-red-700 hover:bg-red-100" : "border-slate-200 hover:border-blue-400 hover:bg-blue-50 text-slate-700 hover:text-blue-700"}`}
              >
                {webCallActive ? (
                  <><PhoneOff className="w-4 h-4" /> End Web Call</>
                ) : (
                  <><Volume2 className="w-4 h-4" /> Web Call Session</>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Call stats */}
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-border p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <Brain className="w-4 h-4 text-purple-500" />
              <h3 className="font-semibold text-slate-900 text-sm">AI Voice Stack</h3>
            </div>
            <div className="space-y-3">
              {[
                { label: "Voice Platform", value: "VAPI", status: "active" },
                { label: "Speech-to-Text", value: "Deepgram Nova-2 Medical", status: "active" },
                { label: "LLM Brain", value: "GPT-4o via LangGraph", status: "active" },
                { label: "Agent Type", value: "AI Receptionist", status: "active" },
                { label: "Inbound Routing", value: "Auto-detect intent", status: "active" },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-500">{item.label}</p>
                    <p className="text-xs font-medium text-slate-800">{item.value}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                    <span className="text-xs text-green-600">Live</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-border p-5 shadow-sm">
            <h3 className="font-semibold text-slate-900 text-sm mb-3">VAPI Webhook</h3>
            <div className="bg-slate-50 rounded-lg p-3 font-mono text-xs text-slate-600 break-all">
              POST /api/v1/voice/webhook/vapi
            </div>
            <p className="text-xs text-slate-400 mt-2">
              Configure this URL in your VAPI dashboard to receive call events and transcripts.
            </p>
          </div>
        </div>

        {/* Call history */}
        <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="font-semibold text-slate-900 text-sm">Recent Calls</h3>
            <p className="text-slate-400 text-xs mt-0.5">Via VAPI API</p>
          </div>
          <div className="divide-y divide-slate-50 max-h-[480px] overflow-y-auto">
            {isLoading ? (
              <div className="py-8 text-center text-slate-400 text-sm">Loading calls…</div>
            ) : calls.length === 0 ? (
              <div className="py-14 flex flex-col items-center text-slate-400">
                <Phone className="w-10 h-10 mb-3 opacity-20" />
                <p className="text-sm">No calls yet</p>
                <p className="text-xs mt-1">Calls will appear here after VAPI setup</p>
              </div>
            ) : (
              calls.map((call: any) => (
                <div key={call.id} className="px-5 py-3.5 hover:bg-slate-50 transition">
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0",
                      call.type === "outboundPhoneCall" ? "bg-blue-50" : "bg-green-50"
                    )}>
                      {call.type === "outboundPhoneCall" ? (
                        <PhoneOutgoing className="w-3.5 h-3.5 text-blue-600" />
                      ) : (
                        <PhoneIncoming className="w-3.5 h-3.5 text-green-600" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-medium text-slate-800 truncate">
                          {call.customer?.number || call.phoneNumber?.number || "Unknown"}
                        </p>
                        <span className={cn(
                          "text-xs px-1.5 py-0.5 rounded-full font-medium",
                          call.status === "ended" ? "bg-green-50 text-green-700" :
                          call.status === "failed" ? "bg-red-50 text-red-700" :
                          "bg-blue-50 text-blue-700"
                        )}>
                          {call.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 mt-0.5">
                        {call.duration && (
                          <span className="text-xs text-slate-400 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatDuration(Math.round(call.duration))}
                          </span>
                        )}
                        <span className="text-xs text-slate-400">
                          {call.createdAt ? formatDate(call.createdAt) : "—"}
                        </span>
                      </div>
                    </div>
                  </div>
                  {call.summary && (
                    <p className="text-xs text-slate-500 mt-2 ml-11 line-clamp-2">{call.summary}</p>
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
