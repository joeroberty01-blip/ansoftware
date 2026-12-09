export const BUSINESS_LABEL: Record<string, string> = {
  AFYA_NYUMBANI: "Afya Nyumbani",
  AN_GROUP: "AN Group",
  BOTH: "Both",
};
export const STRATEGY_CATEGORY_LABEL: Record<string, string> = {
  SOCIAL_MEDIA: "Social media",
  CONTENT: "Content",
  ADVERTISING: "Advertising",
  PARTNERSHIPS: "Partnerships",
  EVENTS: "Events",
  PRICING: "Pricing & offers",
  REFERRALS: "Referrals",
  TENDERS: "Tenders",
  OTHER: "Other",
};
export const PRIORITY_META: Record<string, { label: string; cls: string }> = {
  LOW: { label: "Low priority", cls: "bg-zinc-100 text-zinc-600" },
  MEDIUM: { label: "Medium priority", cls: "bg-blue-100 text-blue-800" },
  HIGH: { label: "High priority", cls: "bg-red-100 text-red-700" },
};
export const STRATEGY_STATUS_META: Record<string, { label: string; cls: string }> = {
  SUBMITTED: { label: "New", cls: "bg-amber-100 text-amber-800" },
  UNDER_REVIEW: { label: "Under review", cls: "bg-blue-100 text-blue-800" },
  APPROVED: { label: "Approved", cls: "bg-green-100 text-green-800" },
  REJECTED: { label: "Not approved", cls: "bg-red-100 text-red-700" },
  DONE: { label: "Done", cls: "bg-zinc-200 text-zinc-700" },
  WITHDRAWN: { label: "Withdrawn", cls: "bg-zinc-100 text-zinc-500" },
};
export const LEAD_SOURCE_LABEL: Record<string, string> = {
  FACEBOOK: "Facebook",
  INSTAGRAM: "Instagram",
  WHATSAPP: "WhatsApp",
  TIKTOK: "TikTok",
  WEBSITE: "Website",
  REFERRAL: "Referral",
  WALK_IN: "Walk-in",
  PHONE_CALL: "Phone call",
  EVENT: "Event",
  FIELD_VISIT: "Field visit",
  OTHER: "Other",
};
export const LEAD_STATUS_META: Record<string, { label: string; cls: string }> = {
  NEW: { label: "New", cls: "bg-amber-100 text-amber-800" },
  CONTACTED: { label: "Contacted", cls: "bg-blue-100 text-blue-800" },
  INTERESTED: { label: "Interested", cls: "bg-indigo-100 text-indigo-800" },
  CONVERTED: { label: "Became a client", cls: "bg-green-100 text-green-800" },
  NOT_INTERESTED: { label: "Not interested", cls: "bg-zinc-100 text-zinc-500" },
};

export function Badge({ meta }: { meta: { label: string; cls: string } }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${meta.cls}`}>{meta.label}</span>;
}
