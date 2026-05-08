"use client";

import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { documentsApi } from "@/lib/api";
import { formatDate, cn } from "@/lib/utils";
import {
  Upload, Search, FileText, Trash2, CheckCircle2,
  Loader2, X, Database, Brain,
} from "lucide-react";
import toast from "react-hot-toast";

const DOC_TYPES = ["lab_result", "imaging", "clinical_note", "discharge_summary", "prescription", "referral", "other"];

export default function DocumentsPage() {
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [ragResults, setRagResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [uploadForm, setUploadForm] = useState({
    patient_id: "", title: "", document_type: "other", description: "",
  });

  const { data: documents, isLoading } = useQuery({
    queryKey: ["documents"],
    queryFn: () => documentsApi.list({ limit: 50 }).then((r) => r.data),
  });

  const uploadMutation = useMutation({
    mutationFn: (formData: FormData) => documentsApi.upload(formData),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["documents"] });
      toast.success(`Document uploaded${res.data.is_indexed ? " and indexed for AI search" : ""}`);
    },
    onError: (err: any) => toast.error(`Upload failed: ${err?.response?.data?.detail || err?.message || "Unknown error"}`),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => documentsApi.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["documents"] });
      toast.success("Document deleted");
    },
  });

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!uploadForm.title) {
      toast.error("Please fill in the Document Title first");
      return;
    }
    const fd = new FormData();
    fd.append("file", file);
    fd.append("patient_id", uploadForm.patient_id || "00000000-0000-0000-0000-000000000000");
    fd.append("title", uploadForm.title);
    fd.append("document_type", uploadForm.document_type);
    if (uploadForm.description) fd.append("description", uploadForm.description);
    uploadMutation.mutate(fd);
    e.target.value = "";
  };

  const handleRAGSearch = async () => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const res = await documentsApi.search(searchQuery);
      setRagResults(res.data.results || []);
      if (res.data.results?.length === 0) toast("No matching documents found", { icon: "🔍" });
    } catch {
      toast.error("Search failed");
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Medical Documents</h1>
          <p className="text-slate-500 text-sm mt-1">Upload, index, and search medical records with AI RAG</p>
        </div>
      </div>

      {/* RAG search bar */}
      <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl p-5 text-white">
        <div className="flex items-center gap-2 mb-3">
          <Brain className="w-5 h-5" />
          <h3 className="font-semibold">AI Document Search (RAG)</h3>
        </div>
        <p className="text-blue-100 text-sm mb-4">Ask questions across all indexed patient documents using semantic search</p>
        <div className="flex gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-300" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleRAGSearch()}
              placeholder="e.g. patient with elevated troponin, diabetic patients on metformin..."
              className="w-full bg-white/20 border border-white/30 text-white placeholder-blue-200 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-white/50"
            />
          </div>
          <button
            onClick={handleRAGSearch}
            disabled={isSearching || !searchQuery.trim()}
            className="flex items-center gap-2 bg-white text-blue-700 font-semibold px-5 py-2.5 rounded-xl hover:bg-blue-50 transition disabled:opacity-60"
          >
            {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            Search
          </button>
        </div>
      </div>

      {/* RAG results */}
      {ragResults.length > 0 && (
        <div className="bg-white rounded-xl border border-border shadow-sm">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-blue-500" />
              <h3 className="font-semibold text-slate-900 text-sm">{ragResults.length} Results for "{searchQuery}"</h3>
            </div>
            <button onClick={() => setRagResults([])} className="text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="divide-y divide-slate-50">
            {ragResults.map((r: any, i: number) => (
              <div key={i} className="px-5 py-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-slate-500">
                    {r.metadata?.document_type?.replace("_", " ") || "Document"} •{" "}
                    {r.metadata?.title}
                  </span>
                  <span className="text-xs bg-blue-50 text-blue-700 border border-blue-100 px-2 py-0.5 rounded-full">
                    {Math.round((r.relevance_score || 0) * 100)}% match
                  </span>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">{r.content}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Upload form */}
        <div className="bg-white rounded-xl border border-border shadow-sm">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
            <Upload className="w-4 h-4 text-blue-600" />
            <h3 className="font-semibold text-slate-900 text-sm">Upload Document</h3>
          </div>
          <div className="p-5 space-y-3">
            <div>
              <label className="text-xs font-medium text-slate-600 block mb-1">Patient ID</label>
              <input
                value={uploadForm.patient_id}
                onChange={(e) => setUploadForm({ ...uploadForm, patient_id: e.target.value })}
                placeholder="Patient UUID"
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600 block mb-1">Document Title</label>
              <input
                value={uploadForm.title}
                onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
                placeholder="e.g. CBC Lab Results May 2025"
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600 block mb-1">Document Type</label>
              <select
                value={uploadForm.document_type}
                onChange={(e) => setUploadForm({ ...uploadForm, document_type: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                {DOC_TYPES.map((t) => (
                  <option key={t} value={t}>{t.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())}</option>
                ))}
              </select>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.docx,.doc"
              className="hidden"
              onChange={handleFileSelect}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadMutation.isPending || !uploadForm.patient_id || !uploadForm.title}
              className="w-full flex items-center justify-center gap-2 border-2 border-dashed border-slate-200 hover:border-blue-400 hover:bg-blue-50 disabled:opacity-50 rounded-xl py-6 text-sm text-slate-500 hover:text-blue-600 transition cursor-pointer disabled:cursor-not-allowed"
            >
              {uploadMutation.isPending ? (
                <><Loader2 className="w-4 h-4 animate-spin" />Uploading & Indexing…</>
              ) : (
                <><Upload className="w-4 h-4" />Click to upload PDF, TXT, or DOCX</>
              )}
            </button>
          </div>
        </div>

        {/* Document list */}
        <div className="xl:col-span-2 bg-white rounded-xl border border-border shadow-sm">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="font-semibold text-slate-900 text-sm">
              All Documents
              <span className="ml-2 text-slate-400 font-normal">({(documents || []).length})</span>
            </h3>
          </div>
          <div className="divide-y divide-slate-50">
            {isLoading ? (
              <div className="py-8 text-center text-slate-400 text-sm">Loading…</div>
            ) : (documents || []).length === 0 ? (
              <div className="py-14 flex flex-col items-center text-slate-400">
                <FileText className="w-10 h-10 mb-3 opacity-30" />
                <p className="text-sm">No documents uploaded yet</p>
              </div>
            ) : (
              (documents || []).map((doc: any) => (
                <div key={doc.id} className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50 transition">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0">
                    <FileText className="w-4 h-4 text-slate-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{doc.title}</p>
                    <div className="flex items-center gap-3 mt-0.5">
                      <span className="text-xs text-slate-400 capitalize">{doc.document_type?.replace("_", " ")}</span>
                      <span className="text-xs text-slate-400">{doc.file_name}</span>
                      {doc.file_size_bytes && (
                        <span className="text-xs text-slate-400">
                          {(doc.file_size_bytes / 1024).toFixed(1)} KB
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <span className="text-xs text-slate-400">{formatDate(doc.created_at)}</span>
                    {doc.is_indexed ? (
                      <div className="flex items-center gap-1 text-xs text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3" />AI Indexed
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-full">Not indexed</span>
                    )}
                    <button
                      onClick={() => deleteMutation.mutate(doc.id)}
                      disabled={deleteMutation.isPending}
                      className="text-slate-300 hover:text-red-500 transition p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
