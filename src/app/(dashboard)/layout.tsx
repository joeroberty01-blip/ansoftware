import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getStaffByUserId } from "@/lib/repo/staff";
import { canAccessBilling, canAccessMarketing } from "@/lib/permissions";
import { countNewStrategies } from "@/lib/repo/marketing-workspace";
import { listPendingStaff } from "@/lib/repo/users";
import { listLowStockItems } from "@/lib/repo/inventory";
import { countOutstandingInvoices } from "@/lib/repo/invoices";
import { countBookingsNeedingAction } from "@/lib/repo/bookings";
import { countMissedVisitsForStaff } from "@/lib/repo/home-visits";
import { getAttendanceReminder } from "@/lib/repo/attendance";
import { getAccountTitle } from "@/lib/repo/account-titles";
import { DashboardShell } from "./_components/dashboard-shell";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const staff = user.role === "ADMIN" ? null : await getStaffByUserId(user.id);
  const canBilling = canAccessBilling(user.role, staff?.profession, staff?.is_chief_co);
  const canClinical =
    user.role === "ADMIN" || (staff?.profession !== "ACCOUNTANT" && staff?.profession !== "MARKETING");
  const canMarketing = canAccessMarketing(user.role, staff?.profession);
  const canPartTime = user.role === "ADMIN" || !!staff?.is_chief_co;

  let pendingStaffCount = 0;
  let lowStockCount = 0;
  let outstandingCount = 0;
  let newBookingsCount = 0;
  let newStrategiesCount = 0;

  if (user.role === "ADMIN") {
    // Badge counts are extras: one failing query must not take the whole
    // ERP down, so each falls back to 0 and logs the real error.
    const safe = async <T,>(label: string, run: () => Promise<T>, fallback: T) => {
      try {
        return await run();
      } catch (err) {
        console.error(`[dashboard-layout] ${label} failed:`, err);
        return fallback;
      }
    };
    const [pendingStaff, lowStock, outstanding, newBookings, newStrategies] = await Promise.all([
      safe("listPendingStaff", listPendingStaff, []),
      safe("listLowStockItems", listLowStockItems, []),
      safe("countOutstandingInvoices", countOutstandingInvoices, 0),
      safe("countBookingsNeedingAction", countBookingsNeedingAction, 0),
      safe("countNewStrategies", countNewStrategies, 0),
    ]);
    pendingStaffCount = pendingStaff.length;
    lowStockCount = lowStock.length;
    outstandingCount = outstanding;
    newBookingsCount = newBookings;
    newStrategiesCount = newStrategies;
  }

  // Staff: the bell counts this nurse's own missed visits.
  let missedVisitsCount = 0;
  if (user.role !== "ADMIN" && staff) {
    try {
      missedVisitsCount = await countMissedVisitsForStaff(staff.id);
    } catch (err) {
      console.error("[dashboard-layout] countMissedVisitsForStaff failed:", err);
    }
  }

  // Field staff who have not checked in today see a red reminder at the top
  // of every page until they press "Check in". Office staff and the
  // accountant are not tied to a patient's home.
  let attendanceReminder: { shiftStart: string; lateNow: boolean } | null = null;
  if (
    user.role !== "ADMIN" &&
    staff &&
    staff.profession !== "ADMIN_STAFF" &&
    staff.profession !== "ACCOUNTANT" &&
    staff.profession !== "MARKETING"
  ) {
    try {
      const r = await getAttendanceReminder(staff);
      if (!r.checkedInToday && r.hasPatients) {
        attendanceReminder = { shiftStart: r.shiftStart, lateNow: r.lateNow };
      }
    } catch (err) {
      console.error("[dashboard-layout] getAttendanceReminder failed:", err);
    }
  }

  let accountTitle: string | null = null;
  try {
    accountTitle = await getAccountTitle(user.id);
  } catch (err) {
    console.error("[dashboard-layout] getAccountTitle failed:", err);
  }

  const notificationCount =
    pendingStaffCount + lowStockCount + outstandingCount + newBookingsCount + missedVisitsCount;

  return (
    <DashboardShell
      fullName={user.fullName}
      role={user.role}
      canBilling={canBilling}
      canClinical={canClinical}
      canPartTime={canPartTime}
      canMarketing={canMarketing}
      isChiefCo={!!staff?.is_chief_co}
      accountTitle={accountTitle}
      pendingStaffCount={pendingStaffCount}
      lowStockCount={lowStockCount}
      outstandingCount={outstandingCount}
      newBookingsCount={newBookingsCount}
      newStrategiesCount={newStrategiesCount}
      notificationCount={notificationCount}
      attendanceReminder={attendanceReminder}
    >
      {children}
    </DashboardShell>
  );
}
