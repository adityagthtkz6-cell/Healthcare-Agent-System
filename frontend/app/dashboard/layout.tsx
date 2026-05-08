"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { useAuthStore, useUIStore, useNotificationStore } from "@/lib/store";
import {
  LayoutDashboard, Users, Calendar, Stethoscope, FileText,
  DollarSign, Phone, BarChart2, Settings, LogOut, Bell,
  Menu, X, Heart, Activity, Shield,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard/admin", label: "Overview", icon: LayoutDashboard, roles: ["admin"] },
  { href: "/dashboard/doctor", label: "My Dashboard", icon: Stethoscope, roles: ["doctor"] },
  { href: "/dashboard/receptionist", label: "Receptionist", icon: Phone, roles: ["receptionist", "admin"] },
  { href: "/dashboard/patients", label: "Patients", icon: Users, roles: ["doctor", "nurse", "receptionist", "admin", "billing_staff"] },
  { href: "/dashboard/appointments", label: "Appointments", icon: Calendar, roles: ["doctor", "nurse", "receptionist", "admin"] },
  { href: "/dashboard/triage", label: "Triage", icon: Activity, roles: ["doctor", "nurse", "admin"] },
  { href: "/dashboard/documents", label: "Documents", icon: FileText, roles: ["doctor", "nurse", "admin"] },
  { href: "/dashboard/billing", label: "Billing", icon: DollarSign, roles: ["billing_staff", "admin"] },
  { href: "/dashboard/analytics", label: "Analytics", icon: BarChart2, roles: ["doctor", "admin"] },
  { href: "/dashboard/voice", label: "Voice AI", icon: Phone, roles: ["receptionist", "admin"] },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, logout } = useAuthStore();
  const { sidebarOpen, toggleSidebar } = useUIStore();
  const { unreadCount } = useNotificationStore();

  useEffect(() => {
    if (!isAuthenticated) router.replace("/login");
  }, [isAuthenticated, router]);

  if (!isAuthenticated || !user) return null;

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden">
      {/* Sidebar */}
      <aside className={cn(
        "flex flex-col bg-white border-r border-slate-200 transition-all duration-300 z-30",
        sidebarOpen ? "w-64" : "w-16"
      )}>
        {/* Logo */}
        <div className="flex items-center gap-3 px-4 py-5 border-b border-slate-100">
          <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center flex-shrink-0">
            <Heart className="w-5 h-5 text-white" />
          </div>
          {sidebarOpen && (
            <div>
              <div className="font-bold text-slate-900 leading-none">HealthOS</div>
              <div className="text-xs text-slate-400 mt-0.5">Hospital Platform</div>
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-2 py-4 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-150 group",
                  isActive
                    ? "bg-blue-50 text-blue-700"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                )}
              >
                <Icon className={cn("w-5 h-5 flex-shrink-0", isActive ? "text-blue-600" : "text-slate-400 group-hover:text-slate-600")} />
                {sidebarOpen && <span className="text-sm font-medium">{item.label}</span>}
                {isActive && sidebarOpen && <div className="ml-auto w-1.5 h-1.5 rounded-full bg-blue-600" />}
              </Link>
            );
          })}
        </nav>

        {/* User section */}
        <div className="border-t border-slate-100 p-3">
          {sidebarOpen ? (
            <div className="flex items-center gap-3 px-2 py-2 rounded-lg">
              <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                <span className="text-blue-700 font-semibold text-sm">
                  {user.full_name?.charAt(0).toUpperCase()}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-slate-900 truncate">{user.full_name}</div>
                <div className="text-xs text-slate-400 capitalize">{user.role.replace("_", " ")}</div>
              </div>
              <button onClick={handleLogout} className="text-slate-400 hover:text-red-500 transition">
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button onClick={handleLogout} className="w-full flex justify-center p-2 text-slate-400 hover:text-red-500 transition">
              <LogOut className="w-5 h-5" />
            </button>
          )}
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top bar */}
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-4">
            <button
              onClick={toggleSidebar}
              className="text-slate-400 hover:text-slate-700 transition"
            >
              {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div>
              <h2 className="font-semibold text-slate-900 text-sm">
                {visibleNav.find((n) => pathname.startsWith(n.href))?.label || "Dashboard"}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 bg-green-50 text-green-700 border border-green-200 rounded-full px-3 py-1.5 text-xs font-medium">
              <div className="w-1.5 h-1.5 rounded-full bg-green-500 live-dot" />
              Live
            </div>
            <button className="relative p-2 text-slate-400 hover:text-slate-700 transition rounded-lg hover:bg-slate-50">
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 text-white text-xs rounded-full flex items-center justify-center font-bold">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 border border-blue-200 rounded-lg">
              <Shield className="w-3.5 h-3.5 text-blue-600" />
              <span className="text-blue-700 text-xs font-medium">HIPAA</span>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
