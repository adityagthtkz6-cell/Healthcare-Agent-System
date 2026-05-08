import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: string | Date, format: "short" | "long" | "time" = "short"): string {
  const d = new Date(date);
  if (format === "time") return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  if (format === "long") return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export const TRIAGE_COLORS: Record<string, string> = {
  immediate: "bg-red-100 text-red-800 border-red-200",
  emergent: "bg-orange-100 text-orange-800 border-orange-200",
  urgent: "bg-yellow-100 text-yellow-800 border-yellow-200",
  less_urgent: "bg-lime-100 text-lime-800 border-lime-200",
  non_urgent: "bg-green-100 text-green-800 border-green-200",
};

export const STATUS_COLORS: Record<string, string> = {
  scheduled: "bg-blue-100 text-blue-800",
  confirmed: "bg-cyan-100 text-cyan-800",
  checked_in: "bg-indigo-100 text-indigo-800",
  in_progress: "bg-purple-100 text-purple-800",
  completed: "bg-green-100 text-green-800",
  cancelled: "bg-gray-100 text-gray-600",
  no_show: "bg-red-100 text-red-700",
};

export const INVOICE_STATUS_COLORS: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600",
  pending: "bg-yellow-100 text-yellow-800",
  paid: "bg-green-100 text-green-800",
  partially_paid: "bg-blue-100 text-blue-800",
  denied: "bg-red-100 text-red-800",
};
