"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  GraduationCap,
  FileText,
  Activity as ActivityIcon,
  Eye,
  Trash2,
  CalendarPlus,
  ClipboardList,
  CalendarDays,
} from "@/components/icons";
import { relativeDays } from "@/lib/date-utils";
import { calculatePayroll } from "@/lib/payroll/calculate";
import { AttendanceTab } from "./attendance-tab";

interface Staff {
  id: string;
  staff_number: string;
  photo_url: string | null;
  full_name: string;
  email: string;
  phone: string | null;
  profession: string;
  license_number: string | null;
  license_expiry_date: string | null;
  start_date: string;
  employment_status: string;
  base_salary: string;
  allowances: string;
  leave_balance_days: number;
  is_chief_co: boolean;
  user_status: string;
  highest_education: string | null;
  specialization: string | null;
  skills: string | null;
  certifications: string | null;
}

interface Payroll {
  id: string;
  month: number;
  year: number;
  base_salary: string;
  allowances: string;
  nssf_deduction: string;
  paye_deduction: string;
  other_deductions: string;
  gross_pay: string;
  net_pay: string;
  status: string;
  paid_at: string | null;
  payment_method: string | null;
  payment_reference: string | null;
  payment_account: string | null;
  paid_by_name: string | null;
}

const PAYMENT_METHOD_OPTIONS = [
  { value: "MPESA", label: "M-Pesa" },
  { value: "AIRTEL_MONEY", label: "Airtel Money" },
  { value: "MIXX_BY_YAS", label: "Mixx by Yas" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "CASH", label: "Cash" },
];

const PAYMENT_METHOD_LABEL: Record<string, string> = Object.fromEntries(
  PAYMENT_METHOD_OPTIONS.map((o) => [o.value, o.label])
);

interface LeaveRequest {
  id: string;
  start_date: string;
  end_date: string;
  days: number;
  reason: string;
  status: string;
  decision_note: string | null;
}

interface Duty {
  id: string;
  title: string;
  description: string | null;
  status: string;
  due_date: string | null;
}

interface JobSummary {
  patientsAssigned: number;
  activeVisits: number;
  reportsSubmitted: number;
  tasksCompleted: number;
}

interface ActivityItem {
  id: string;
  type: string;
  message: string;
  occurredAt: string;
}

interface StaffDocument {
  id: string;
  title: string;
  document_type: string;
  file_url: string;
  created_at: string;
}

const DOCUMENT_TYPES = ["ID Card", "CV/Resume", "Academic Certificate", "License Certificate", "Other"];

interface AssignedPatient {
  id: string;
  full_name: string;
  patient_number: string | null;
  gender: string | null;
  phone: string | null;
  last_visit_date: string | null;
}

const DUTY_STATUSES = ["PENDING", "IN_PROGRESS", "COMPLETED"];

const PROFESSIONS = ["NURSE", "DOCTOR", "CHW", "ADMIN_STAFF", "ACCOUNTANT", "MARKETING"];
const EMPLOYMENT_STATUSES = ["ACTIVE", "INACTIVE", "TERMINATED"];

function fmt(value: string) {
  return new Intl.NumberFormat("en-TZ", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function StaffDetailView({
  initialStaff,
  viewerIsAdmin,
  isOwnProfile,
  initialTab = "payroll",
}: {
  initialStaff: Staff;
  viewerIsAdmin: boolean;
  isOwnProfile: boolean;
  initialTab?: "payroll" | "attendance";
}) {
  const [staff, setStaff] = useState<Staff>(initialStaff);
  const [tab, setTab] = useState<
    "payroll" | "attendance" | "leave" | "duties" | "performance" | "patients"
  >(initialTab);

  // --- Assigned patients ---
  const [assignedPatients, setAssignedPatients] = useState<AssignedPatient[]>([]);
  const [loadingPatients, setLoadingPatients] = useState(true);

  const loadAssignedPatients = useCallback(async () => {
    setLoadingPatients(true);
    const url = viewerIsAdmin
      ? `/api/patients?staffId=${staff.id}`
      : `/api/patients?assignedToMe=true`;
    const res = await fetch(url);
    const json = await res.json();
    setAssignedPatients(json.patients ?? []);
    setLoadingPatients(false);
  }, [staff.id, viewerIsAdmin]);

  useEffect(() => {
    loadAssignedPatients();
  }, [loadAssignedPatients]);

  // --- Reset password (Admin only) ---
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [tempPassword, setTempPassword] = useState<string | null>(null);

  const onResetPassword = async () => {
    setResetError(null);
    setResetting(true);
    try {
      const res = await fetch(`/api/staff/${staff.id}/reset-password`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setResetError(json.error ?? "Failed to reset password.");
        return;
      }
      setTempPassword(json.temporaryPassword);
      setShowResetConfirm(false);
    } catch {
      setResetError("Network error.");
    } finally {
      setResetting(false);
    }
  };

  // --- Job summary + recent activity ---
  const [jobSummary, setJobSummary] = useState<JobSummary | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);

  const loadSummary = useCallback(async () => {
    const res = await fetch(`/api/staff/${staff.id}/summary`);
    if (!res.ok) return;
    const json = await res.json();
    setJobSummary(json.summary ?? null);
    setActivity(json.activity ?? []);
  }, [staff.id]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  // --- Documents ---
  const [documents, setDocuments] = useState<StaffDocument[]>([]);
  const [loadingDocuments, setLoadingDocuments] = useState(true);
  const [docTitle, setDocTitle] = useState("");
  const [docType, setDocType] = useState("ID Card");
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);

  const loadDocuments = useCallback(async () => {
    setLoadingDocuments(true);
    const res = await fetch(`/api/staff/${staff.id}/documents`);
    const json = await res.json();
    setDocuments(json.documents ?? []);
    setLoadingDocuments(false);
  }, [staff.id]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const onUploadDocument = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fileInput = form.elements.namedItem("file") as HTMLInputElement;
    const file = fileInput.files?.[0];
    if (!file || !docTitle.trim()) {
      setDocError("Choose a file and enter the document name.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setDocError("The file is bigger than 4MB. Take a smaller photo or compress the PDF.");
      return;
    }
    setDocError(null);
    setUploadingDoc(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("title", docTitle);
      formData.append("documentType", docType);
      const res = await fetch(`/api/staff/${staff.id}/documents`, {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setDocError(json.error ?? "Failed to upload document.");
        return;
      }
      setDocTitle("");
      form.reset();
      await loadDocuments();
    } catch {
      setDocError("Network error.");
    } finally {
      setUploadingDoc(false);
    }
  };

  const onDeleteDocument = async (docId: string) => {
    if (!window.confirm("Delete this document?")) return;
    await fetch(`/api/staff/${staff.id}/documents/${docId}`, { method: "DELETE" });
    await loadDocuments();
  };

  // --- Edit profile (Admin only) ---
  const [editing, setEditing] = useState(false);
  const [profession, setProfession] = useState(staff.profession);
  const [licenseNumber, setLicenseNumber] = useState(staff.license_number ?? "");
  const [licenseExpiryDate, setLicenseExpiryDate] = useState(
    staff.license_expiry_date?.slice(0, 10) ?? ""
  );
  const [employmentStatus, setEmploymentStatus] = useState(staff.employment_status);
  const [isChiefCo, setIsChiefCo] = useState(staff.is_chief_co);
  const [baseSalary, setBaseSalary] = useState(staff.base_salary);
  const [allowances, setAllowances] = useState(staff.allowances);
  const [highestEducation, setHighestEducation] = useState(staff.highest_education ?? "");
  const [specialization, setSpecialization] = useState(staff.specialization ?? "");
  const [skills, setSkills] = useState(staff.skills ?? "");
  const [certifications, setCertifications] = useState(staff.certifications ?? "");
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/staff/${staff.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profession,
          licenseNumber,
          licenseExpiryDate,
          employmentStatus,
          isChiefCo,
          baseSalary,
          allowances,
          highestEducation,
          specialization,
          skills,
          certifications,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEditError(json.error ?? "Failed to save.");
        return;
      }
      setStaff((prev) => ({
        ...prev,
        profession: json.staff.profession,
        license_number: json.staff.license_number,
        license_expiry_date: json.staff.license_expiry_date,
        employment_status: json.staff.employment_status,
        is_chief_co: json.staff.is_chief_co,
        base_salary: json.staff.base_salary,
        allowances: json.staff.allowances,
        highest_education: json.staff.highest_education,
        specialization: json.staff.specialization,
        skills: json.staff.skills,
        certifications: json.staff.certifications,
      }));
      setEditing(false);
    } catch {
      setEditError("Network error.");
    } finally {
      setSaving(false);
    }
  };

  // --- Deactivate (Admin only, not own profile) ---
  const [deactivating, setDeactivating] = useState(false);
  const [deactivateError, setDeactivateError] = useState<string | null>(null);

  const onDeactivate = async () => {
    if (
      !window.confirm(
        `Remove ${staff.full_name} from the team? They will be removed from the active staff list and won't be able to sign in. Their payroll history is kept.`
      )
    ) {
      return;
    }
    setDeactivateError(null);
    setDeactivating(true);
    try {
      const res = await fetch(`/api/staff/${staff.id}/deactivate`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setDeactivateError(json.error ?? "Failed to remove staff.");
        return;
      }
      setStaff((prev) => ({
        ...prev,
        employment_status: json.staff.employment_status,
      }));
    } catch {
      setDeactivateError("Network error.");
    } finally {
      setDeactivating(false);
    }
  };

  // --- Photo upload (Admin only) ---
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const onPhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoError(null);
    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append("photo", file);
      const res = await fetch(`/api/staff/${staff.id}/photo`, {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setPhotoError(json.error ?? "Failed to upload photo.");
        return;
      }
      setStaff((prev) => ({ ...prev, photo_url: json.staff.photo_url }));
    } catch {
      setPhotoError("Network error.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  // --- Payroll ---
  const [payrolls, setPayrolls] = useState<Payroll[]>([]);
  const [loadingPayroll, setLoadingPayroll] = useState(true);
  const [payMonth, setPayMonth] = useState(new Date().getMonth() + 1);
  const [payYear, setPayYear] = useState(new Date().getFullYear());
  const [otherDeductions, setOtherDeductions] = useState("0");
  const [applyNssf, setApplyNssf] = useState(true);
  const [payrollError, setPayrollError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payFormId, setPayFormId] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState("MPESA");
  const [payReference, setPayReference] = useState("");
  const [payAccount, setPayAccount] = useState("");
  // Rewrite this month's salary at payment (Admin): null = pay as generated.
  const [payEdit, setPayEdit] = useState<{
    baseSalary: string;
    allowances: string;
    otherDeductions: string;
    applyNssf: boolean;
    reason: string;
  } | null>(null);

  const openPayForm = (payrollId: string) => {
    setPayrollError(null);
    setPayMethod("MPESA");
    setPayReference("");
    setPayAccount("");
    setPayEdit(null);
    setPayFormId(payrollId);
  };

  const onPaySalary = async (e: React.FormEvent) => {
    e.preventDefault();
    const payrollId = payFormId;
    if (!payrollId) return;
    setPayrollError(null);
    setPayingId(payrollId);
    try {
      const res = await fetch(`/api/payroll/${payrollId}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod: payMethod,
          paymentReference: payReference,
          paymentAccount: payAccount,
          ...(payEdit ? { edit: payEdit } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPayrollError(json.error ?? "Failed to pay salary.");
        return;
      }
      setPayFormId(null);
      await loadPayrolls();
    } catch {
      setPayrollError("Network error.");
    } finally {
      setPayingId(null);
    }
  };

  const loadPayrolls = useCallback(async () => {
    setLoadingPayroll(true);
    const res = await fetch(`/api/payroll?staffId=${staff.id}`);
    const json = await res.json();
    setPayrolls(json.payrolls ?? []);
    setLoadingPayroll(false);
  }, [staff.id]);

  useEffect(() => {
    loadPayrolls();
  }, [loadPayrolls]);

  const onGeneratePayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayrollError(null);
    setGenerating(true);
    try {
      const res = await fetch("/api/payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          staffId: staff.id,
          month: payMonth,
          year: payYear,
          otherDeductions,
          applyNssf,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPayrollError(json.error ?? "Failed to generate payroll.");
        return;
      }
      setOtherDeductions("0");
      await loadPayrolls();
    } catch {
      setPayrollError("Network error.");
    } finally {
      setGenerating(false);
    }
  };

  // --- Leave ---
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [loadingLeave, setLoadingLeave] = useState(true);
  const [leaveStart, setLeaveStart] = useState("");
  const [leaveEnd, setLeaveEnd] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);

  const loadLeaves = useCallback(async () => {
    setLoadingLeave(true);
    const res = await fetch(`/api/leave-requests?staffId=${staff.id}`);
    const json = await res.json();
    setLeaves(json.leaveRequests ?? []);
    setLoadingLeave(false);
  }, [staff.id]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  const onRequestLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeaveError(null);
    setRequesting(true);
    try {
      const res = await fetch("/api/leave-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startDate: leaveStart,
          endDate: leaveEnd,
          reason: leaveReason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setLeaveError(json.error ?? "Failed to request leave.");
        return;
      }
      setLeaveStart("");
      setLeaveEnd("");
      setLeaveReason("");
      await loadLeaves();
    } catch {
      setLeaveError("Network error.");
    } finally {
      setRequesting(false);
    }
  };

  const onDecide = async (id: string, decision: "APPROVED" | "REJECTED") => {
    setLeaveError(null);
    setDecidingId(id);
    try {
      const res = await fetch(`/api/leave-requests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const json = await res.json();
      if (!res.ok) {
        setLeaveError(json.error ?? "Failed to decide.");
        return;
      }
      await loadLeaves();
      const staffRes = await fetch(
        viewerIsAdmin ? `/api/staff/${staff.id}` : `/api/staff/me`
      );
      const staffJson = await staffRes.json();
      if (staffJson.staff) {
        setStaff((prev) => ({
          ...prev,
          leave_balance_days: staffJson.staff.leave_balance_days,
        }));
      }
    } catch {
      setLeaveError("Network error.");
    } finally {
      setDecidingId(null);
    }
  };

  // --- Duties ---
  const [duties, setDuties] = useState<Duty[]>([]);
  const [loadingDuties, setLoadingDuties] = useState(true);
  const [dutyTitle, setDutyTitle] = useState("");
  const [dutyDescription, setDutyDescription] = useState("");
  const [dutyDueDate, setDutyDueDate] = useState("");
  const [dutyError, setDutyError] = useState<string | null>(null);
  const [addingDuty, setAddingDuty] = useState(false);
  const [dutyBusyId, setDutyBusyId] = useState<string | null>(null);

  const dutiesBaseUrl = viewerIsAdmin
    ? `/api/staff/${staff.id}/duties`
    : `/api/staff/me/duties`;

  const loadDuties = useCallback(async () => {
    setLoadingDuties(true);
    const res = await fetch(dutiesBaseUrl);
    const json = await res.json();
    setDuties(json.duties ?? []);
    setLoadingDuties(false);
  }, [dutiesBaseUrl]);

  useEffect(() => {
    loadDuties();
  }, [loadDuties]);

  const onAddDuty = async (e: React.FormEvent) => {
    e.preventDefault();
    setDutyError(null);
    setAddingDuty(true);
    try {
      const res = await fetch(dutiesBaseUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: dutyTitle,
          description: dutyDescription || undefined,
          dueDate: dutyDueDate || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setDutyError(json.error ?? "Failed to add task.");
        return;
      }
      setDutyTitle("");
      setDutyDescription("");
      setDutyDueDate("");
      await loadDuties();
    } catch {
      setDutyError("Network error.");
    } finally {
      setAddingDuty(false);
    }
  };

  const onDutyStatusChange = async (dutyId: string, status: string) => {
    setDutyError(null);
    setDutyBusyId(dutyId);
    try {
      const res = await fetch(`${dutiesBaseUrl}/${dutyId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok) {
        setDutyError(json.error ?? "Failed to change status.");
        return;
      }
      await loadDuties();
    } catch {
      setDutyError("Network error.");
    } finally {
      setDutyBusyId(null);
    }
  };

  const onDeleteDuty = async (dutyId: string) => {
    if (!window.confirm("Delete this duty?")) return;
    setDutyError(null);
    setDutyBusyId(dutyId);
    try {
      const res = await fetch(`${dutiesBaseUrl}/${dutyId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = await res.json();
        setDutyError(json.error ?? "Failed to delete task.");
        return;
      }
      await loadDuties();
    } catch {
      setDutyError("Network error.");
    } finally {
      setDutyBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          {staff.photo_url ? (
            <img
              src={staff.photo_url}
              alt={staff.full_name}
              className="h-16 w-16 rounded-lg object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-zinc-200 text-xs text-zinc-500">
              No Photo
            </div>
          )}
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
              {staff.full_name}
            </h1>
            <p className="text-sm text-zinc-600">
              {staff.profession}
              {staff.is_chief_co && (
                <span className="ml-2 rounded-full bg-brand-orange-light px-2 py-0.5 text-[11px] font-semibold text-brand-orange">
                  Chief C.O
                </span>
              )}{" "}
              — Username: {staff.email}
            </p>
            <p className="text-xs text-zinc-500">ID: {staff.staff_number}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <div className="flex gap-2">
            {viewerIsAdmin && !editing && (
              <button
                onClick={() => setEditing(true)}
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:bg-zinc-50"
              >
                Edit
              </button>
            )}
            {(viewerIsAdmin || isOwnProfile) && (
              <a
                href={`/api/staff/${staff.id}/id-card`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:bg-zinc-50"
              >
                Download ID Card (PDF)
              </a>
            )}
            {viewerIsAdmin && (
              <button
                onClick={() => {
                  setResetError(null);
                  setTempPassword(null);
                  setShowResetConfirm(true);
                }}
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:bg-zinc-50"
              >
                Reset Password
              </button>
            )}
            {viewerIsAdmin && !isOwnProfile && staff.employment_status !== "TERMINATED" && (
              <button
                onClick={onDeactivate}
                disabled={deactivating}
                className="rounded border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                {deactivating ? "Removing..." : "Remove Staff"}
              </button>
            )}
          </div>
          {deactivateError && (
            <p className="text-xs text-red-600">{deactivateError}</p>
          )}
          {showResetConfirm && (
            <div className="flex w-72 flex-col gap-2 rounded-lg border border-zinc-300 bg-white p-3 shadow-sm">
              <p className="text-xs text-zinc-700">
                Generate a new temporary password for {staff.full_name}? Their
                current password will stop working immediately.
              </p>
              {resetError && <p className="text-xs text-red-600">{resetError}</p>}
              <div className="flex gap-2">
                <button
                  onClick={onResetPassword}
                  disabled={resetting}
                  className="rounded border border-zinc-900 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {resetting ? "Resetting..." : "Confirm Reset"}
                </button>
                <button
                  onClick={() => setShowResetConfirm(false)}
                  disabled={resetting}
                  className="rounded border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
          {tempPassword && (
            <div className="flex w-72 flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 shadow-sm">
              <p className="text-xs font-medium text-amber-900">
                New temporary password (shown once — save it now):
              </p>
              <div className="flex items-center justify-between gap-2 rounded border border-amber-300 bg-white px-2 py-1.5">
                <code className="text-sm font-semibold tracking-wide text-zinc-900">
                  {tempPassword}
                </code>
                <button
                  onClick={() => navigator.clipboard.writeText(tempPassword)}
                  className="text-xs font-medium text-brand-blue underline"
                >
                  Copy
                </button>
              </div>
              <p className="text-[11px] text-amber-800">
                Share this with {staff.full_name} securely. It will not be shown
                again — reset again if it's lost.
              </p>
              <button
                onClick={() => setTempPassword(null)}
                className="self-start text-xs font-medium text-zinc-600 underline"
              >
                Dismiss
              </button>
            </div>
          )}
          {viewerIsAdmin && (
            <label className="cursor-pointer text-xs font-medium text-brand-blue underline">
              {uploadingPhoto ? "Uploading photo..." : "Upload/Change Photo"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={onPhotoSelected}
                disabled={uploadingPhoto}
                className="hidden"
              />
            </label>
          )}
        </div>
      </div>
      {photoError && (
        <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          {photoError}
        </p>
      )}

      {editing ? (
        <form
          onSubmit={onSaveEdit}
          className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-zinc-600">Profession</label>
              <select
                value={profession}
                onChange={(e) => setProfession(e.target.value)}
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              >
                {PROFESSIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-zinc-600">Employment Status</label>
              <select
                value={employmentStatus}
                onChange={(e) => setEmploymentStatus(e.target.value)}
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              >
                {EMPLOYMENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-start gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={isChiefCo}
                onChange={(e) => setIsChiefCo(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <span className="font-medium text-zinc-900">Chief C.O (Chief Clinical Officer)</span>
                <span className="block text-xs text-zinc-500">
                  Can record Part-time visits and see all patients.
                </span>
              </span>
            </label>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-zinc-600">Licence Number</label>
              <input
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value)}
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-zinc-600">Licence Expires</label>
              <input
                type="date"
                value={licenseExpiryDate}
                onChange={(e) => setLicenseExpiryDate(e.target.value)}
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-zinc-600">Basic Salary</label>
              <input
                value={baseSalary}
                onChange={(e) => setBaseSalary(e.target.value)}
                inputMode="decimal"
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-zinc-600">Allowances</label>
              <input
                value={allowances}
                onChange={(e) => setAllowances(e.target.value)}
                inputMode="decimal"
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-zinc-600">Highest Education</label>
              <input
                value={highestEducation}
                onChange={(e) => setHighestEducation(e.target.value)}
                placeholder="e.g. Bachelor of Science in Nursing"
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-zinc-600">Specialization</label>
              <input
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="e.g. Community Health Nursing"
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
            </div>
            <div className="flex flex-col gap-1 sm:col-span-2">
              <label className="text-xs font-medium text-zinc-600">
                Skills (comma-separated)
              </label>
              <input
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder="e.g. Patient Care, First Aid, IV Administration"
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
            </div>
            <div className="flex flex-col gap-1 sm:col-span-2">
              <label className="text-xs font-medium text-zinc-600">
                Certifications (comma-separated)
              </label>
              <input
                value={certifications}
                onChange={(e) => setCertifications(e.target.value)}
                placeholder="e.g. BLS Certification, CPR Certified"
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
            </div>
          </div>
          {editError && (
            <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
              {editError}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-brand-blue px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-blue-dark disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs text-zinc-500">Phone</p>
              <p className="font-medium">{staff.phone ?? "-"}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Start Date</p>
              <p className="font-medium">{staff.start_date.slice(0, 10)}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Employment Status</p>
              <p className="font-medium">{staff.employment_status}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Licence</p>
              <p className="font-medium">{staff.license_number ?? "-"}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Licence Expires</p>
              <p className="font-medium">
                {staff.license_expiry_date?.slice(0, 10) ?? "-"}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Basic Salary</p>
              <p className="font-medium">{fmt(staff.base_salary)}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Allowances</p>
              <p className="font-medium">{fmt(staff.allowances)}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Leave Balance</p>
              <p className="font-medium">{staff.leave_balance_days} days</p>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
            <ClipboardList className="h-4 w-4 text-brand-blue" /> Job Summary
          </h2>
          {jobSummary ? (
            <ul className="flex flex-col gap-2 text-sm">
              <li className="flex items-center justify-between">
                <span className="text-zinc-500">Total Patients Assigned</span>
                <span className="font-medium text-zinc-900">{jobSummary.patientsAssigned}</span>
              </li>
              <li className="flex items-center justify-between">
                <span className="text-zinc-500">Active Visits</span>
                <span className="font-medium text-zinc-900">{jobSummary.activeVisits}</span>
              </li>
              <li className="flex items-center justify-between">
                <span className="text-zinc-500">Reports Submitted</span>
                <span className="font-medium text-zinc-900">{jobSummary.reportsSubmitted}</span>
              </li>
              <li className="flex items-center justify-between">
                <span className="text-zinc-500">Tasks Completed</span>
                <span className="font-medium text-zinc-900">{jobSummary.tasksCompleted}</span>
              </li>
            </ul>
          ) : (
            <p className="text-sm text-zinc-500">Loading...</p>
          )}
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
            <GraduationCap className="h-4 w-4 text-brand-blue" /> Skills & Qualifications
          </h2>
          <ul className="flex flex-col gap-2 text-sm">
            <li className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-zinc-500">Highest Education</span>
              <span className="truncate text-right font-medium text-zinc-900">
                {staff.highest_education || "-"}
              </span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-zinc-500">Professional License</span>
              <span className="truncate text-right font-medium text-zinc-900">
                {staff.profession}
              </span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-zinc-500">License Number</span>
              <span className="truncate text-right font-medium text-zinc-900">
                {staff.license_number || "-"}
              </span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-zinc-500">Specialization</span>
              <span className="truncate text-right font-medium text-zinc-900">
                {staff.specialization || "-"}
              </span>
            </li>
          </ul>
          {staff.skills && (
            <div className="mt-3">
              <p className="mb-1.5 text-xs text-zinc-500">Skills</p>
              <div className="flex flex-wrap gap-1.5">
                {staff.skills.split(",").map((s) => s.trim()).filter(Boolean).map((s) => (
                  <span key={s} className="rounded-full bg-brand-blue-light px-2 py-0.5 text-xs font-medium text-brand-blue">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}
          {staff.certifications && (
            <div className="mt-3">
              <p className="mb-1.5 text-xs text-zinc-500">Certifications</p>
              <div className="flex flex-wrap gap-1.5">
                {staff.certifications.split(",").map((s) => s.trim()).filter(Boolean).map((s) => (
                  <span key={s} className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
              <FileText className="h-4 w-4 text-brand-blue" /> Documents
            </h2>
          </div>
          {loadingDocuments ? (
            <p className="text-sm text-zinc-500">Loading...</p>
          ) : documents.length === 0 ? (
            <p className="text-sm text-zinc-500">No documents uploaded.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {documents.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-zinc-900">{d.title}</p>
                    <p className="text-xs text-zinc-400">
                      Uploaded on {d.created_at.slice(0, 10)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <a
                      href={d.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-zinc-400 hover:text-brand-blue"
                    >
                      <Eye className="h-4 w-4" />
                    </a>
                    {viewerIsAdmin && (
                      <button
                        type="button"
                        onClick={() => onDeleteDocument(d.id)}
                        className="text-zinc-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {(viewerIsAdmin || isOwnProfile) && (
            <form onSubmit={onUploadDocument} className="mt-3 flex flex-col gap-2 border-t border-zinc-100 pt-3">
              <input
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Document title"
                className="rounded border border-zinc-300 px-2 py-1.5 text-xs"
              />
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="rounded border border-zinc-300 px-2 py-1.5 text-xs"
              >
                {DOCUMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                type="file"
                name="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="text-xs"
              />
              <p className="text-[11px] text-zinc-400">PDF or photo (JPEG, PNG, WEBP), up to 4MB.</p>
              {docError && <p className="text-xs text-red-600">{docError}</p>}
              <button
                type="submit"
                disabled={uploadingDoc}
                className="rounded bg-brand-blue px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-blue-dark disabled:opacity-50"
              >
                {uploadingDoc ? "Uploading..." : "Upload Document"}
              </button>
            </form>
          )}
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
            <ActivityIcon className="h-4 w-4 text-brand-blue" /> Recent Activity
          </h2>
          {activity.length === 0 ? (
            <p className="text-sm text-zinc-500">No recent activity.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {activity.map((a) => (
                <li key={`${a.type}-${a.id}`} className="flex gap-2 text-sm">
                  <span
                    className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                      a.type === "REPORT_SUBMITTED"
                        ? "bg-blue-500"
                        : a.type === "VISIT_COMPLETED"
                        ? "bg-green-500"
                        : "bg-amber-500"
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-zinc-900">{a.message}</p>
                    <p className="text-xs text-zinc-400">
                      {new Date(a.occurredAt).toLocaleString("en-TZ", {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-zinc-900">Quick Actions</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Link
            href={`/home-visits/new?staffId=${staff.id}`}
            className="flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-700 hover:border-brand-blue hover:text-brand-blue"
          >
            <CalendarPlus className="h-4 w-4" /> Assign New Visit
          </Link>
          <button
            type="button"
            onClick={() => setTab("duties")}
            className="flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-700 hover:border-brand-blue hover:text-brand-blue"
          >
            <ClipboardList className="h-4 w-4" /> Create Task
          </button>
          <Link
            href={`/home-visits?staffId=${staff.id}`}
            className="flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-700 hover:border-brand-blue hover:text-brand-blue"
          >
            <CalendarDays className="h-4 w-4" /> View Schedule
          </Link>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto border-b border-zinc-200">
        <button
          onClick={() => setTab("payroll")}
          className={`px-3 py-2 text-sm font-medium ${
            tab === "payroll"
              ? "border-b-2 border-zinc-900 text-zinc-900"
              : "text-zinc-500"
          }`}
        >
          Payroll
        </button>
        <button
          onClick={() => setTab("attendance")}
          className={`px-3 py-2 text-sm font-medium ${
            tab === "attendance"
              ? "border-b-2 border-zinc-900 text-zinc-900"
              : "text-zinc-500"
          }`}
        >
          Attendance
        </button>
        <button
          onClick={() => setTab("leave")}
          className={`px-3 py-2 text-sm font-medium ${
            tab === "leave"
              ? "border-b-2 border-zinc-900 text-zinc-900"
              : "text-zinc-500"
          }`}
        >
          Leave Requests
        </button>
        <button
          onClick={() => setTab("patients")}
          className={`px-3 py-2 text-sm font-medium ${
            tab === "patients"
              ? "border-b-2 border-zinc-900 text-zinc-900"
              : "text-zinc-500"
          }`}
        >
          Patients
        </button>
        <button
          onClick={() => setTab("duties")}
          className={`px-3 py-2 text-sm font-medium ${
            tab === "duties"
              ? "border-b-2 border-zinc-900 text-zinc-900"
              : "text-zinc-500"
          }`}
        >
          Duties
        </button>
        <button
          onClick={() => setTab("performance")}
          className={`px-3 py-2 text-sm font-medium ${
            tab === "performance"
              ? "border-b-2 border-zinc-900 text-zinc-900"
              : "text-zinc-500"
          }`}
        >
          Performance
        </button>
      </div>

      {tab === "attendance" && <AttendanceTab staffId={staff.id} staffName={staff.full_name} />}

      {tab === "payroll" && (
        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          {viewerIsAdmin && (
            <form
              onSubmit={onGeneratePayroll}
              className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4"
            >
              <select
                value={payMonth}
                onChange={(e) => setPayMonth(Number(e.target.value))}
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={payYear}
                onChange={(e) => setPayYear(Number(e.target.value))}
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
              <input
                value={otherDeductions}
                onChange={(e) => setOtherDeductions(e.target.value)}
                placeholder="Other Deductions"
                inputMode="decimal"
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
              <button
                type="submit"
                disabled={generating}
                className="rounded bg-brand-blue px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-blue-dark disabled:opacity-50"
              >
                {generating ? "Creating..." : "Create Payroll"}
              </button>
              <label className="col-span-2 flex items-center gap-1.5 text-xs font-medium text-zinc-600 sm:col-span-4">
                <input
                  type="checkbox"
                  checked={applyNssf}
                  onChange={(e) => setApplyNssf(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-zinc-300"
                />
                Deduct NSSF (10% of gross pay)
              </label>
            </form>
          )}
          {payrollError && (
            <p className="mb-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
              {payrollError}
            </p>
          )}
          {payFormId && (
            <form
              onSubmit={onPaySalary}
              className="mb-4 grid grid-cols-1 gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <p className="col-span-full text-sm font-semibold text-zinc-900">
                Confirm payment of{" "}
                {(() => {
                  const target = payrolls.find((x) => x.id === payFormId);
                  return target
                    ? `${MONTH_NAMES[target.month - 1]} ${target.year} (TZS ${fmt(target.net_pay)})`
                    : "salary";
                })()}
                . The amount will be added to Expenses automatically.
              </p>
              {(() => {
                const target = payrolls.find((x) => x.id === payFormId);
                if (!target) return null;
                if (!payEdit) {
                  return (
                    <button
                      type="button"
                      onClick={() =>
                        setPayEdit({
                          baseSalary: String(Number(target.base_salary)),
                          allowances: String(Number(target.allowances)),
                          otherDeductions: String(Number(target.other_deductions)),
                          applyNssf: Number(target.nssf_deduction) > 0,
                          reason: "",
                        })
                      }
                      className="col-span-full justify-self-start text-sm font-semibold text-brand-blue underline"
                    >
                      Edit salary for this month
                    </button>
                  );
                }
                const valid = [payEdit.baseSalary, payEdit.allowances, payEdit.otherDeductions].every((v) =>
                  /^\d+(\.\d{1,2})?$/.test(v.trim())
                );
                const calc = valid
                  ? calculatePayroll({
                      baseSalary: payEdit.baseSalary.trim(),
                      allowances: payEdit.allowances.trim(),
                      otherDeductions: payEdit.otherDeductions.trim(),
                      applyNssf: payEdit.applyNssf,
                    })
                  : null;
                const field = (key: "baseSalary" | "allowances" | "otherDeductions", label: string) => (
                  <label className="flex flex-col gap-1 text-xs font-medium text-zinc-600">
                    {label} (TZS)
                    <input
                      inputMode="decimal"
                      value={payEdit[key]}
                      onChange={(e) => setPayEdit({ ...payEdit, [key]: e.target.value.replace(/,/g, "") })}
                      className="rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm"
                    />
                  </label>
                );
                return (
                  <div className="col-span-full grid grid-cols-1 gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 sm:grid-cols-2 lg:grid-cols-4">
                    <p className="col-span-full text-xs font-semibold text-amber-900">
                      Editing this month&apos;s salary only. The staff profile&apos;s salary stays the same.
                    </p>
                    {field("baseSalary", "Basic salary")}
                    {field("allowances", "Allowances")}
                    {field("otherDeductions", "Other deductions")}
                    <label className="flex items-center gap-2 self-end pb-2 text-sm text-zinc-700">
                      <input
                        type="checkbox"
                        checked={payEdit.applyNssf}
                        onChange={(e) => setPayEdit({ ...payEdit, applyNssf: e.target.checked })}
                      />
                      Deduct NSSF (10%)
                    </label>
                    <input
                      value={payEdit.reason}
                      onChange={(e) => setPayEdit({ ...payEdit, reason: e.target.value })}
                      placeholder="Reason for the change (required), e.g. 5 days unpaid leave"
                      className="col-span-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm"
                    />
                    <p className="col-span-full text-sm text-zinc-800">
                      {calc ? (
                        <>
                          Gross TZS {fmt(calc.grossPay)} − NSSF {fmt(calc.nssfDeduction)} − PAYE{" "}
                          {fmt(calc.payeDeduction)} − other {fmt(calc.otherDeductions)} ={" "}
                          <span className={`font-semibold ${calc.netPay.startsWith("-") ? "text-red-700" : "text-zinc-900"}`}>
                            net TZS {fmt(calc.netPay)}
                          </span>{" "}
                          <span className="text-zinc-500">(was {fmt(target.net_pay)})</span>
                        </>
                      ) : (
                        <span className="text-red-700">Enter amounts as numbers, e.g. 450000.</span>
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={() => setPayEdit(null)}
                      className="col-span-full justify-self-start text-xs font-semibold text-zinc-600 underline"
                    >
                      Undo changes, pay as generated
                    </button>
                  </div>
                );
              })()}
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              >
                {PAYMENT_METHOD_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <input
                value={payAccount}
                onChange={(e) => setPayAccount(e.target.value)}
                placeholder="Account / number paid to"
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
              <input
                value={payReference}
                onChange={(e) => setPayReference(e.target.value)}
                placeholder={
                  payMethod === "CASH"
                    ? "Reference (optional)"
                    : "Reference / transaction number"
                }
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={payingId === payFormId}
                  className="rounded bg-brand-blue px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-blue-dark disabled:opacity-50"
                >
                  {payingId === payFormId ? "Paying..." : payEdit ? "Save changes and pay" : "Confirm Payment"}
                </button>
                <button
                  type="button"
                  onClick={() => setPayFormId(null)}
                  className="rounded border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-white"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
          {loadingPayroll ? (
            <p className="text-sm text-zinc-500">Loading...</p>
          ) : payrolls.length === 0 ? (
            <p className="text-sm text-zinc-500">No payroll yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  <th className="py-2 pr-4">Month</th>
                  <th className="py-2 pr-4 text-right">Gross</th>
                  <th className="py-2 pr-4 text-right">NSSF</th>
                  <th className="py-2 pr-4 text-right">PAYE</th>
                  <th className="py-2 pr-4 text-right">Net Pay</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Payment Date</th>
                  <th className="py-2 pr-4">Method / Account</th>
                  <th className="py-2 pr-4">Reference</th>
                  {viewerIsAdmin && <th className="py-2 pr-4"></th>}
                </tr>
              </thead>
              <tbody>
                {payrolls.map((p) => (
                  <tr key={p.id} className="border-b border-zinc-100 last:border-0">
                    <td className="py-2 pr-4">
                      {MONTH_NAMES[p.month - 1]} {p.year}
                    </td>
                    <td className="py-2 pr-4 text-right">{fmt(p.gross_pay)}</td>
                    <td className="py-2 pr-4 text-right">{fmt(p.nssf_deduction)}</td>
                    <td className="py-2 pr-4 text-right">{fmt(p.paye_deduction)}</td>
                    <td className="py-2 pr-4 text-right font-medium">
                      {fmt(p.net_pay)}
                    </td>
                    <td className="py-2 pr-4">
                      <span
                        className={
                          p.status === "PAID"
                            ? "font-medium text-green-700"
                            : "font-medium text-amber-700"
                        }
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-2 pr-4">
                      {p.paid_at ? p.paid_at.slice(0, 10) : "-"}
                    </td>
                    <td className="py-2 pr-4">
                      {p.payment_method
                        ? PAYMENT_METHOD_LABEL[p.payment_method] ?? p.payment_method
                        : "-"}
                      {p.payment_account && (
                        <span className="block text-xs text-zinc-500">
                          {p.payment_account}
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-4">
                      {p.payment_reference ?? "-"}
                      {p.paid_by_name && (
                        <span className="block text-xs text-zinc-500">
                          Confirmed by {p.paid_by_name}
                        </span>
                      )}
                    </td>
                    {viewerIsAdmin && (
                      <td className="py-2 pr-4 text-right">
                        {p.status === "PENDING" && (
                          <button
                            onClick={() => openPayForm(p.id)}
                            disabled={payingId === p.id}
                            className="rounded bg-brand-blue px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-blue-dark disabled:opacity-50"
                          >
                            Pay Salary
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === "leave" && (
        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          {isOwnProfile && (
            <form
              onSubmit={onRequestLeave}
              className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-4"
            >
              <input
                type="date"
                value={leaveStart}
                onChange={(e) => setLeaveStart(e.target.value)}
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
              <input
                type="date"
                value={leaveEnd}
                onChange={(e) => setLeaveEnd(e.target.value)}
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
              <input
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="Reason"
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm sm:col-span-1"
              />
              <button
                type="submit"
                disabled={requesting}
                className="rounded bg-brand-blue px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-blue-dark disabled:opacity-50"
              >
                {requesting ? "Requesting..." : "Request Leave"}
              </button>
            </form>
          )}
          {leaveError && (
            <p className="mb-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
              {leaveError}
            </p>
          )}
          {loadingLeave ? (
            <p className="text-sm text-zinc-500">Loading...</p>
          ) : leaves.length === 0 ? (
            <p className="text-sm text-zinc-500">No leave requests.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4 text-right">Days</th>
                  <th className="py-2 pr-4">Reason</th>
                  <th className="py-2 pr-4">Status</th>
                  {viewerIsAdmin && <th className="py-2 pr-4"></th>}
                </tr>
              </thead>
              <tbody>
                {leaves.map((l) => (
                  <tr key={l.id} className="border-b border-zinc-100 last:border-0">
                    <td className="py-2 pr-4">
                      {l.start_date.slice(0, 10)} — {l.end_date.slice(0, 10)}
                    </td>
                    <td className="py-2 pr-4 text-right">{l.days}</td>
                    <td className="py-2 pr-4">{l.reason}</td>
                    <td className="py-2 pr-4">{l.status}</td>
                    {viewerIsAdmin && (
                      <td className="py-2 pr-4">
                        {l.status === "PENDING" && (
                          <div className="flex gap-2">
                            <button
                              onClick={() => onDecide(l.id, "APPROVED")}
                              disabled={decidingId === l.id}
                              className="text-xs font-medium text-green-700 underline disabled:opacity-50"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => onDecide(l.id, "REJECTED")}
                              disabled={decidingId === l.id}
                              className="text-xs font-medium text-red-700 underline disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === "duties" && (
        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          {viewerIsAdmin && (
            <form
              onSubmit={onAddDuty}
              className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <input
                value={dutyTitle}
                onChange={(e) => setDutyTitle(e.target.value)}
                placeholder="Duty Title"
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
              <input
                value={dutyDescription}
                onChange={(e) => setDutyDescription(e.target.value)}
                placeholder="Notes (optional)"
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
              <input
                type="date"
                value={dutyDueDate}
                onChange={(e) => setDutyDueDate(e.target.value)}
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
              <button
                type="submit"
                disabled={addingDuty}
                className="rounded bg-brand-blue px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-blue-dark disabled:opacity-50"
              >
                {addingDuty ? "Adding..." : "Assign Duty"}
              </button>
            </form>
          )}
          {dutyError && (
            <p className="mb-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
              {dutyError}
            </p>
          )}
          {loadingDuties ? (
            <p className="text-sm text-zinc-500">Loading...</p>
          ) : duties.length === 0 ? (
            <p className="text-sm text-zinc-500">No duties assigned.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  <th className="py-2 pr-4">Duty</th>
                  <th className="py-2 pr-4">Description</th>
                  <th className="py-2 pr-4">Deadline</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4"></th>
                </tr>
              </thead>
              <tbody>
                {duties.map((d) => (
                  <tr key={d.id} className="border-b border-zinc-100 last:border-0">
                    <td className="py-2 pr-4 font-medium">{d.title}</td>
                    <td className="py-2 pr-4">{d.description ?? "-"}</td>
                    <td className="py-2 pr-4">
                      {d.due_date?.slice(0, 10) ?? "-"}
                    </td>
                    <td className="py-2 pr-4">
                      <select
                        value={d.status}
                        onChange={(e) => onDutyStatusChange(d.id, e.target.value)}
                        disabled={dutyBusyId === d.id}
                        className="rounded border border-zinc-300 px-2 py-1 text-xs"
                      >
                        {DUTY_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 pr-4 text-right">
                      {viewerIsAdmin && (
                        <button
                          onClick={() => onDeleteDuty(d.id)}
                          disabled={dutyBusyId === d.id}
                          className="text-xs font-medium text-red-700 underline disabled:opacity-50"
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === "performance" && (
        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <p className="text-xs text-zinc-500">Visits — This Month</p>
          <p className="mt-1 text-2xl font-semibold text-zinc-900">0</p>
          <p className="mt-3 text-sm text-zinc-500">
            This feature is coming soon.
          </p>
        </div>
      )}

      {tab === "patients" && (
        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          {loadingPatients ? (
            <p className="text-sm text-zinc-500">Loading...</p>
          ) : assignedPatients.length === 0 ? (
            <p className="text-sm text-zinc-500">
              No patients are currently assigned to {staff.full_name}.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-xs text-zinc-500">
                    <th className="pb-2 pr-4 font-medium">Patient</th>
                    <th className="pb-2 pr-4 font-medium">Patient No.</th>
                    <th className="pb-2 pr-4 font-medium">Gender</th>
                    <th className="pb-2 pr-4 font-medium">Phone</th>
                    <th className="pb-2 pr-4 font-medium">Last Visit</th>
                  </tr>
                </thead>
                <tbody>
                  {assignedPatients.map((p) => (
                    <tr key={p.id} className="border-b border-zinc-100 last:border-0">
                      <td className="py-2 pr-4">
                        <Link
                          href={`/patients/${p.id}`}
                          className="font-medium text-brand-blue hover:underline"
                        >
                          {p.full_name}
                        </Link>
                      </td>
                      <td className="py-2 pr-4 text-zinc-600">
                        {p.patient_number ?? "-"}
                      </td>
                      <td className="py-2 pr-4 text-zinc-600">{p.gender ?? "-"}</td>
                      <td className="py-2 pr-4 text-zinc-600">{p.phone ?? "-"}</td>
                      <td className="py-2 pr-4 text-zinc-600">
                        {p.last_visit_date ? relativeDays(p.last_visit_date) : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
