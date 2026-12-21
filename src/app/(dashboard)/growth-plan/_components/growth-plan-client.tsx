"use client";

import dynamic from "next/dynamic";

// Settings live in this browser's storage, so the plan renders in the browser only.
const GrowthPlanView = dynamic(() => import("./growth-plan-view"), {
  ssr: false,
  loading: () => <div className="p-6 text-sm text-zinc-500">Loading...</div>,
});

export function GrowthPlanClient() {
  return <GrowthPlanView />;
}
