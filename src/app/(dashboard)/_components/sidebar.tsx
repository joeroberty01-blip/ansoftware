"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  LayoutDashboard,
  Wallet,
  Receipt,
  Banknote,
  Users,
  HeartPulse,
  MapPinned,
  Package,
  BarChart3,
  ClipboardList,
  FileText,
  FileSpreadsheet,
  Megaphone,
  Settings,
  Repeat,
  UserCheck,
  Briefcase,
  Camera,
  Lightbulb,
  UserPlus,
  Phone,
  TrendingUp,
  ShieldCheck,
  type LucideIcon,
} from "@/components/icons";
import type { UserRole } from "@/lib/types";

export interface NavItem {
  label: string;
  labelForStaff?: string;
  href: string | ((role: UserRole) => string);
  icon: LucideIcon;
  hideForStaff?: boolean;
  /** Its own button in the desktop top bar, next to Dashboard (not inside a menu). */
  topBar?: boolean;
  /** Clinical = patient care pages; billing = invoices/receipts. */
  area?: "clinical" | "billing" | "marketing";
  /** Admin and the Chief C.O only. */
  partTimeOnly?: boolean;
  /** A clinical page the Marketing Officer may also open (read only). */
  alsoMarketing?: boolean;
  badgeKey?: "pendingStaff" | "lowStock" | "outstanding" | "newBookings" | "newStrategies";
  group: "main" | "billing" | "other";
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, group: "main" },
  { label: "Patients", href: "/patients", icon: HeartPulse, area: "clinical", group: "main" },
  { label: "Home Visits", href: "/home-visits", icon: MapPinned, area: "clinical", alsoMarketing: true, group: "main" },
  // Leads and bookings together; the badge counts bookings needing action (Admins).
  { label: "Clients & Follow-ups", href: "/follow-ups", icon: Phone, area: "marketing", badgeKey: "newBookings", group: "main" },
  {
    label: "Part-time Visits",
    href: "/part-time-visits",
    icon: Repeat,
    partTimeOnly: true,
    group: "main",
  },
  {
    label: "Attendance",
    href: "/attendance",
    icon: UserCheck,
    hideForStaff: true,
    group: "main",
  },
  {
    label: "Staff Management",
    labelForStaff: "My Profile",
    href: (role) => (role === "ADMIN" ? "/staff" : "/staff/me"),
    icon: Users,
    badgeKey: "pendingStaff",
    group: "main",
  },
  {
    label: "Finance/Accounting",
    href: "/finance",
    icon: Wallet,
    hideForStaff: true,
    group: "billing",
  },
  {
    label: "Expenses",
    href: "/expenses",
    icon: FileSpreadsheet,
    hideForStaff: true,
    group: "billing",
  },
  {
    label: "Billing/Invoices",
    href: "/billing",
    icon: Receipt,
    area: "billing",
    badgeKey: "outstanding",
    group: "billing",
  },
  {
    label: "Auto Invoicing",
    href: "/billing/auto",
    icon: Repeat,
    area: "billing",
    group: "billing",
  },
  {
    label: "Afya Insurance",
    href: "/insurance",
    icon: ShieldCheck,
    area: "billing",
    group: "billing",
  },
  {
    label: "Receipts",
    href: "/receipts",
    icon: Banknote,
    area: "billing",
    group: "billing",
  },
  {
    label: "Inventory",
    href: "/inventory",
    icon: Package,
    badgeKey: "lowStock",
    group: "billing",
  },
  {
    label: "Reports",
    href: "/reports",
    icon: BarChart3,
    hideForStaff: true,
    group: "other",
  },
  {
    label: "Documents",
    href: "/documents",
    icon: FileText,
    area: "clinical",
    group: "other",
  },
  {
    label: "Marketing Tools",
    href: "/marketing",
    icon: Megaphone,
    area: "marketing",
    group: "other",
  },
  {
    label: "Contents",
    href: "/marketing/contents",
    icon: Camera,
    area: "marketing",
    group: "other",
  },
  {
    label: "AN Group",
    href: "/an-group",
    icon: Briefcase,
    area: "marketing",
    group: "other",
  },
  {
    label: "All Leads",
    href: "/marketing/leads",
    icon: UserPlus,
    area: "marketing",
    group: "other",
  },
  {
    label: "Strategy Ideas",
    href: "/marketing/strategies",
    icon: Lightbulb,
    area: "marketing",
    badgeKey: "newStrategies",
    group: "other",
  },
  {
    label: "Visit Summary",
    href: "/marketing/visits",
    icon: BarChart3,
    area: "marketing",
    group: "other",
  },
  {
    label: "Work Reports",
    href: "/work-reports",
    icon: ClipboardList,
    group: "other",
  },
  {
    label: "Growth Plan 2027",
    href: "/growth-plan",
    icon: TrendingUp,
    hideForStaff: true,
    topBar: true,
    group: "other",
  },
  {
    label: "Settings",
    href: "/settings",
    icon: Settings,
    group: "other",
  },
];

export function Sidebar({
  role,
  canBilling = false,
  canClinical = true,
  canPartTime = false,
  canMarketing = false,
  pendingStaffCount = 0,
  lowStockCount = 0,
  outstandingCount = 0,
  newBookingsCount = 0,
  newStrategiesCount = 0,
  onNavigate,
}: {
  role: UserRole;
  canBilling?: boolean;
  canClinical?: boolean;
  canPartTime?: boolean;
  canMarketing?: boolean;
  pendingStaffCount?: number;
  lowStockCount?: number;
  outstandingCount?: number;
  newBookingsCount?: number;
  newStrategiesCount?: number;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentSearch = searchParams.toString();

  const badgeValues: Record<string, number> = {
    pendingStaff: pendingStaffCount,
    lowStock: lowStockCount,
    outstanding: outstandingCount,
    newBookings: newBookingsCount,
    newStrategies: newStrategiesCount,
  };

  const items = NAV_ITEMS.filter((item) => {
    if (item.hideForStaff && role === "STAFF") return false;
    if (item.area === "billing" && !canBilling) return false;
    if (item.area === "clinical" && !canClinical && !(item.alsoMarketing && canMarketing)) return false;
    if (item.partTimeOnly && !canPartTime) return false;
    if (item.area === "marketing" && !canMarketing) return false;
    return true;
  });

  const groups: { key: NavItem["group"]; label: string }[] = [
    { key: "main", label: "Care" },
    { key: "billing", label: role === "ADMIN" ? "Finance" : "Operations" },
    { key: "other", label: "Other" },
  ];

  return (
    <nav className="flex flex-1 flex-col gap-4 overflow-y-auto p-3">
      {groups.map((group) => {
        const groupItems = items.filter((i) => i.group === group.key);
        if (groupItems.length === 0) return null;
        return (
          <div key={group.key} className="flex flex-col gap-1">
            <p className="px-3 pb-0.5 text-[10px] font-bold tracking-widest text-zinc-400 uppercase">
              {group.label}
            </p>
            {groupItems.map((item) => {
              const href =
                typeof item.href === "function" ? item.href(role) : item.href;
              const [itemPath, itemQuery] = href.split("?");
              const isActive = itemQuery
                ? pathname === itemPath && currentSearch === itemQuery
                : pathname === itemPath;
              const Icon = item.icon;
              const badge = item.badgeKey ? badgeValues[item.badgeKey] : 0;
              const label =
                role !== "ADMIN" && item.labelForStaff ? item.labelForStaff : item.label;
              return (
                <Link
                  key={item.label}
                  href={href}
                  onClick={onNavigate}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-brand-blue text-white shadow-sm"
                      : "text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="flex-1">{label}</span>
                  {badge > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-brand-orange-light text-brand-orange"
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
