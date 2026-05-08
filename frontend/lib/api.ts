import axios from "axios";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const api = axios.create({
  baseURL: `${API_URL}/api/v1`,
  headers: { "Content-Type": "application/json" },
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("access_token");
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    if (error.response?.status === 401 && typeof window !== "undefined") {
      const refreshToken = localStorage.getItem("refresh_token");
      if (refreshToken) {
        try {
          const res = await axios.post(`${API_URL}/api/v1/auth/refresh`, {
            refresh_token: refreshToken,
          });
          localStorage.setItem("access_token", res.data.access_token);
          localStorage.setItem("refresh_token", res.data.refresh_token);
          error.config.headers.Authorization = `Bearer ${res.data.access_token}`;
          return api.request(error.config);
        } catch {
          localStorage.clear();
          window.location.href = "/login";
        }
      }
    }
    return Promise.reject(error);
  }
);

// Auth
export const authApi = {
  login: (email: string, password: string) =>
    api.post("/auth/login", { email, password }),
  register: (data: Record<string, unknown>) => api.post("/auth/register", data),
  me: () => api.get("/auth/me"),
  refresh: (token: string) => api.post("/auth/refresh", { refresh_token: token }),
};

// Patients
export const patientsApi = {
  list: (params?: Record<string, unknown>) => api.get("/patients", { params }),
  get: (id: string) => api.get(`/patients/${id}`),
  create: (data: Record<string, unknown>) => api.post("/patients", data),
  getVitals: (id: string, limit?: number) =>
    api.get(`/patients/${id}/vitals`, { params: { limit } }),
  recordVitals: (id: string, data: Record<string, unknown>) =>
    api.post(`/patients/${id}/vitals`, data),
  getAnalytics: (id: string) => api.get(`/patients/${id}/analytics`),
};

// Appointments
export const appointmentsApi = {
  list: (params?: Record<string, unknown>) => api.get("/appointments", { params }),
  get: (id: string) => api.get(`/appointments/${id}`),
  create: (data: Record<string, unknown>) => api.post("/appointments", data),
  update: (id: string, data: Record<string, unknown>) => api.patch(`/appointments/${id}`, data),
  cancel: (id: string, reason?: string) =>
    api.delete(`/appointments/${id}`, { params: { reason } }),
  getAvailableSlots: (doctorId: string, date: string) =>
    api.get("/appointments/available-slots", { params: { doctor_id: doctorId, date } }),
};

// Doctors
export const doctorsApi = {
  list: (params?: Record<string, unknown>) => api.get("/doctors", { params }),
  get: (id: string) => api.get(`/doctors/${id}`),
  create: (data: Record<string, unknown>) => api.post("/doctors", data),
  dashboard: () => api.get("/doctors/dashboard"),
  getSchedule: (id: string) => api.get(`/doctors/${id}/schedule`),
  addSchedule: (id: string, data: Record<string, unknown>) =>
    api.post(`/doctors/${id}/schedule`, data),
  getSlots: (id: string, date: string) =>
    api.get(`/doctors/${id}/available-slots`, { params: { date } }),
};

// Triage
export const triageApi = {
  create: (data: Record<string, unknown>) => api.post("/triage", data),
  list: (params?: Record<string, unknown>) => api.get("/triage", { params }),
  get: (id: string) => api.get(`/triage/${id}`),
};

// Billing
export const billingApi = {
  autoGenerate: (data: Record<string, unknown>) => api.post("/billing/auto-generate", data),
  listInvoices: (params?: Record<string, unknown>) =>
    api.get("/billing/invoices", { params }),
  getInvoice: (id: string) => api.get(`/billing/invoices/${id}`),
  updateInvoice: (id: string, data: Record<string, unknown>) =>
    api.patch(`/billing/invoices/${id}`, data),
  analytics: () => api.get("/billing/analytics"),
};

// Documents
export const documentsApi = {
  upload: (formData: FormData) =>
    api.post("/documents/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),
  list: (params?: Record<string, unknown>) => api.get("/documents", { params }),
  search: (query: string, patientId?: string) =>
    api.post("/documents/search", null, { params: { query, patient_id: patientId } }),
  delete: (id: string) => api.delete(`/documents/${id}`),
};

// Agents
export const agentsApi = {
  chat: (data: Record<string, unknown>) => api.post("/agents/receptionist/chat", data),
  triage: (data: Record<string, unknown>) => api.post("/agents/triage", data),
  billing: (data: Record<string, unknown>) => api.post("/agents/billing/analyze", data),
  ragSearch: (query: string, patientId?: string) =>
    api.post("/agents/rag/search", null, { params: { query, patient_id: patientId } }),
};

// Voice
export const voiceApi = {
  outboundCall: (data: Record<string, unknown>) => api.post("/voice/call/outbound", data),
  webCall: (data: Record<string, unknown>) => api.post("/voice/call/web", data),
  listCalls: (limit?: number) => api.get("/voice/calls", { params: { limit } }),
  transcribe: (formData: FormData) =>
    api.post("/voice/transcribe", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),
};

// Analytics
export const analyticsApi = {
  overview: () => api.get("/analytics/overview"),
  appointmentTrends: (days?: number) =>
    api.get("/analytics/appointments/trends", { params: { days } }),
  triageDistribution: (days?: number) =>
    api.get("/analytics/triage/distribution", { params: { days } }),
  revenueSummary: (months?: number) =>
    api.get("/analytics/revenue/summary", { params: { months } }),
  riskStratification: () => api.get("/analytics/patients/risk-stratification"),
  callsSummary: (days?: number) =>
    api.get("/analytics/calls/summary", { params: { days } }),
};
