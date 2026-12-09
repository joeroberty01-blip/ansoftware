"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { LeadsView } from "../../marketing/_components/leads-view";
import { ClientsTab } from "./clients-tab";
import { LedgerTab } from "./ledger-tab";
import { OverviewTab } from "./overview-tab";
import { TendersTab } from "./tenders-tab";

// Overview and Income show company money: Admins only.
const TABS = [
  { key: "overview", label: "Overview", adminOnly: true },
  { key: "tenders", label: "Tenders", adminOnly: false },
  { key: "follow-ups", label: "Follow-ups", adminOnly: false },
  { key: "clients", label: "Cleaning Clients", adminOnly: false },
  { key: "income", label: "Income", adminOnly: true },
  { key: "expenses", label: "Expenses", adminOnly: false },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export function AnGroupView({ isAdmin }: { isAdmin: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const tabs = TABS.filter((t) => isAdmin || !t.adminOnly);
  const requested = params.get("tab");
  const tab: TabKey = tabs.some((t) => t.key === requested) ? (requested as TabKey) : tabs[0].key;

  const openTab = (key: string) => router.replace(`/an-group?tab=${key}`, { scroll: false });

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900">AN Group</h1>
        <p className="text-sm text-zinc-500">
          {isAdmin
            ? "The cleaning branch of Afya Nyumbani. Its books are kept here, apart from the home-care finance."
            : "The cleaning branch of Afya Nyumbani: tenders, cleaning clients and the expenses you record."}
        </p>
      </div>

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0 print:hidden">
        <div role="tablist" aria-label="AN Group sections" className="flex w-max gap-1 rounded-xl bg-zinc-100 p-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => openTab(t.key)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === t.key ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "overview" && <OverviewTab onOpenTab={openTab} />}
      {tab === "tenders" && <TendersTab />}
      {tab === "follow-ups" && <LeadsView scope="AN_GROUP" embedded isAdmin={isAdmin} />}
      {tab === "clients" && <ClientsTab isAdmin={isAdmin} />}
      {tab === "income" && <LedgerTab key="income" kind="income" />}
      {tab === "expenses" && <LedgerTab key="expenses" kind="expenses" ownOnly={!isAdmin} />}
    </div>
  );
}
