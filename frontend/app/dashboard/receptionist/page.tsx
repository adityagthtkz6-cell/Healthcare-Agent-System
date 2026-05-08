"use client";

import { useState, useRef, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { agentsApi, voiceApi } from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import {
  Send, Phone, PhoneOff, Bot, User, Mic, MicOff,
  Loader2, Sparkles, Activity,
} from "lucide-react";
import { cn } from "@/lib/utils";
import toast from "react-hot-toast";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  intent?: string;
}

export default function ReceptionistPage() {
  const { user } = useAuthStore();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      content: "Hello! I'm the HealthOS AI Receptionist. I can help you schedule appointments, look up patient records, answer questions about our services, and handle incoming calls. How can I assist you today?",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isCallActive, setIsCallActive] = useState(false);
  const [callData, setCallData] = useState<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const chatMutation = useMutation({
    mutationFn: (message: string) => {
      const history = messages
        .filter((m) => m.id !== "welcome")
        .map((m) => ({ role: m.role === "user" ? "human" : "ai", content: m.content }));
      return agentsApi.chat({
        message,
        session_id: sessionId,
        conversation_history: history,
      });
    },
    onSuccess: (res) => {
      const data = res.data;
      if (!sessionId) setSessionId(data.session_id);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          role: "assistant",
          content: data.response,
          timestamp: new Date(),
          intent: data.intent,
        },
      ]);
    },
    onError: () => toast.error("AI is temporarily unavailable. Please try again."),
  });

  const webCallMutation = useMutation({
    mutationFn: () => voiceApi.webCall({ metadata: { initiated_by: user?.id } }),
    onSuccess: (res) => {
      setCallData(res.data);
      setIsCallActive(true);
      toast.success("Web call session started");
    },
    onError: () => toast.error("Failed to start voice call. Check VAPI configuration."),
  });

  const handleSend = () => {
    const msg = input.trim();
    if (!msg) return;
    setMessages((prev) => [
      ...prev,
      { id: Date.now().toString(), role: "user", content: msg, timestamp: new Date() },
    ]);
    setInput("");
    chatMutation.mutate(msg);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const quickActions = [
    "Schedule a new appointment",
    "Check patient availability for Dr. Smith",
    "Cancel appointment for tomorrow",
    "What are today's appointments?",
    "Register a new patient",
    "Check insurance coverage",
  ];

  return (
    <div className="flex gap-6 h-[calc(100vh-160px)]">
      {/* Chat panel */}
      <div className="flex-1 flex flex-col bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-gradient-to-r from-blue-50 to-indigo-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center">
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900">AI Receptionist</h3>
              <div className="flex items-center gap-1.5 mt-0.5">
                <div className="w-1.5 h-1.5 bg-green-500 rounded-full live-dot" />
                <span className="text-xs text-slate-500">Powered by GPT-4o + LangGraph</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => webCallMutation.mutate()}
              disabled={isCallActive || webCallMutation.isPending}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition",
                isCallActive
                  ? "bg-red-100 text-red-700 border border-red-200"
                  : "bg-green-600 text-white hover:bg-green-700"
              )}
            >
              {webCallMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isCallActive ? (
                <PhoneOff className="w-4 h-4" />
              ) : (
                <Phone className="w-4 h-4" />
              )}
              {isCallActive ? "End Call" : "Voice Call"}
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={cn("flex gap-3", msg.role === "user" ? "flex-row-reverse" : "flex-row")}
            >
              <div className={cn(
                "w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-1",
                msg.role === "assistant" ? "bg-blue-100" : "bg-slate-100"
              )}>
                {msg.role === "assistant" ? (
                  <Bot className="w-4 h-4 text-blue-600" />
                ) : (
                  <User className="w-4 h-4 text-slate-600" />
                )}
              </div>
              <div className={cn("max-w-[75%] space-y-1")}>
                <div className={cn(
                  "px-4 py-3 rounded-2xl text-sm leading-relaxed",
                  msg.role === "assistant"
                    ? "bg-slate-50 text-slate-800 rounded-tl-sm border border-slate-100"
                    : "bg-blue-600 text-white rounded-tr-sm"
                )}>
                  {msg.content}
                </div>
                <div className={cn("flex items-center gap-2", msg.role === "user" ? "justify-end" : "justify-start")}>
                  <span className="text-xs text-slate-400">
                    {msg.timestamp.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                  {msg.intent && msg.intent !== "general_inquiry" && (
                    <span className="text-xs bg-blue-50 text-blue-600 border border-blue-100 px-2 py-0.5 rounded-full">
                      {msg.intent.replace(/_/g, " ")}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}

          {chatMutation.isPending && (
            <div className="flex gap-3">
              <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                <Bot className="w-4 h-4 text-blue-600" />
              </div>
              <div className="bg-slate-50 border border-slate-100 px-4 py-3 rounded-2xl rounded-tl-sm flex items-center gap-1.5">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="w-2 h-2 bg-slate-400 rounded-full animate-bounce"
                    style={{ animationDelay: `${i * 0.15}s` }}
                  />
                ))}
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="px-5 pb-5 pt-3 border-t border-slate-100">
          <div className="flex items-end gap-3">
            <div className="flex-1 relative">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type a message or ask me to schedule an appointment..."
                rows={1}
                className="w-full resize-none bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                style={{ minHeight: "44px", maxHeight: "120px" }}
              />
            </div>
            <button
              onClick={handleSend}
              disabled={!input.trim() || chatMutation.isPending}
              className="w-11 h-11 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl flex items-center justify-center transition flex-shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-400 mt-2 text-center">
            AI may make mistakes. Verify critical information with staff.
          </p>
        </div>
      </div>

      {/* Right panel: quick actions + call status */}
      <div className="w-72 flex flex-col gap-4">
        {/* Quick actions */}
        <div className="bg-white rounded-xl border border-border p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <h3 className="font-semibold text-slate-900 text-sm">Quick Actions</h3>
          </div>
          <div className="space-y-2">
            {quickActions.map((action) => (
              <button
                key={action}
                onClick={() => {
                  setInput(action);
                }}
                className="w-full text-left text-xs text-slate-600 hover:text-blue-700 bg-slate-50 hover:bg-blue-50 border border-slate-100 hover:border-blue-200 px-3 py-2.5 rounded-lg transition"
              >
                {action}
              </button>
            ))}
          </div>
        </div>

        {/* Voice call status */}
        {isCallActive && callData && (
          <div className="bg-green-50 border border-green-200 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-2 h-2 bg-green-500 rounded-full live-dot" />
              <h3 className="font-semibold text-green-800 text-sm">Call Active</h3>
            </div>
            <p className="text-xs text-green-700 mb-1">Call ID: {callData.id?.slice(0, 12)}…</p>
            <p className="text-xs text-green-600">Voice AI is handling this call via VAPI + Deepgram</p>
            <button
              onClick={() => setIsCallActive(false)}
              className="mt-3 w-full flex items-center justify-center gap-2 bg-red-600 text-white text-xs font-medium py-2 rounded-lg hover:bg-red-700 transition"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              End Call
            </button>
          </div>
        )}

        {/* AI capabilities */}
        <div className="bg-white rounded-xl border border-border p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <Activity className="w-4 h-4 text-blue-500" />
            <h3 className="font-semibold text-slate-900 text-sm">AI Capabilities</h3>
          </div>
          <div className="space-y-2">
            {[
              { label: "Appointment Scheduling", status: "active" },
              { label: "Patient Lookup", status: "active" },
              { label: "Insurance Verification", status: "active" },
              { label: "VAPI Voice Calls", status: "active" },
              { label: "Medical RAG Search", status: "active" },
            ].map((cap) => (
              <div key={cap.label} className="flex items-center justify-between">
                <span className="text-xs text-slate-600">{cap.label}</span>
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                  <span className="text-xs text-green-600">Ready</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
