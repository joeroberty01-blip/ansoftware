"use client";

import { PaymentStatusBadge } from "../../_components/status-badge";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { invoiceWhatsApp, whatsappLink } from "@/lib/invoice-messages";

interface InvoiceItem {
  id: string;
  description: string;
  quantity: string;
  unit_price: string;
  total: string;
}
interface Payment {
  id: string;
  amount: string;
  method: string;
  reference: string | null;
  notes: string | null;
  paid_at: string;
}
type DocType = "QUOTATION" | "PROFORMA" | "INVOICE" | "TAX_INVOICE";

const CONVERSION_TARGET_LABEL: Partial<Record<DocType, string>> = {
  QUOTATION: "Convert to Invoice",
  PROFORMA: "Convert to Tax Invoice",
};
const PAYABLE_TYPES: DocType[] = ["INVOICE", "TAX_INVOICE"];

interface InvoiceDetail {
  id: string;
  document_number: string;
  doc_type: DocType;
  client_name: string;
  client_phone: string;
  client_email: string | null;
  issue_date: string;
  due_date: string | null;
  subtotal: string;
  tax_amount: string;
  total_amount: string;
  amount_paid: string;
  payment_status: string;
  notes: string | null;
  converted_from_id: string | null;
  items: InvoiceItem[];
  payments: Payment[];
}

const PAYMENT_METHODS = [
  "CASH",
  "MPESA",
  "AIRTEL_MONEY",
  "MIXX_BY_YAS",
  "BANK_TRANSFER",
];

function fmt(value: string) {
  return new Intl.NumberFormat("en-TZ", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

export default function BillingDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null);
  const [paymentInstructions, setPaymentInstructions] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [reference, setReference] = useState("");
  const [payError, setPayError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [converting, setConverting] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/invoices/${id}`);
    const json = await res.json();
    setInvoice(json.invoice ?? null);
    setPaymentInstructions(json.paymentInstructions ?? null);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const onPay = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayError(null);
    setPaying(true);
    try {
      const res = await fetch(`/api/invoices/${id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          method,
          reference: reference || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPayError(json.error ?? "Could not record the payment.");
        return;
      }
      setAmount("");
      setReference("");
      await load();
      if (json.payment?.id) {
        window.open(
          `/print/receipts/${id}/${json.payment.id}`,
          "_blank",
          "noopener,noreferrer"
        );
      }
    } catch {
      setPayError("Network error.");
    } finally {
      setPaying(false);
    }
  };

  const onConvert = async () => {
    setConvertError(null);
    setConverting(true);
    try {
      const res = await fetch(`/api/invoices/${id}/convert-to-invoice`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setConvertError(json.error ?? "Could not convert.");
        return;
      }
      window.location.href = `/billing/${json.invoice.id}`;
    } catch {
      setConvertError("Network error.");
    } finally {
      setConverting(false);
    }
  };

  const onCancel = async () => {
    if (!invoice) return;
    if (
      !window.confirm(
        `Are you sure you want to cancel ${invoice.document_number}? This cannot be undone.`
      )
    ) {
      return;
    }
    setCancelError(null);
    setCancelling(true);
    try {
      const res = await fetch(`/api/invoices/${id}/cancel`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setCancelError(json.error ?? "Could not cancel.");
        return;
      }
      await load();
    } catch {
      setCancelError("Network error.");
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return <div className="p-6 text-sm text-zinc-500">Loading...</div>;
  }
  if (!invoice) {
    return <div className="p-6 text-sm text-zinc-500">Not found.</div>;
  }

  const convertLabel = CONVERSION_TARGET_LABEL[invoice.doc_type];
  const isPayable = PAYABLE_TYPES.includes(invoice.doc_type);
  const canPay =
    invoice.payment_status !== "PAID" &&
    invoice.payment_status !== "CANCELLED";
  const canCancel =
    invoice.payment_status !== "CANCELLED" &&
    Number(invoice.amount_paid) === 0;

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
            {invoice.document_number}
          </h1>
          <p className="text-sm text-zinc-600">
            {invoice.doc_type} — {invoice.client_name}
          </p>
        </div>
        <div className="flex gap-2">
          {convertLabel && (
            <button
              onClick={onConvert}
              disabled={converting}
              className="rounded bg-brand-blue px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-blue-dark disabled:opacity-50"
            >
              {converting ? "Converting..." : convertLabel}
            </button>
          )}
          {PAYABLE_TYPES.includes(invoice.doc_type) && invoice.payment_status !== "CANCELLED" && (
            <a
              href={whatsappLink(
                invoice.client_phone,
                invoiceWhatsApp({
                  documentNumber: invoice.document_number,
                  clientName: invoice.client_name,
                  items: invoice.items.map((i) => ({ description: i.description, total: i.total })),
                  totalAmount: invoice.total_amount,
                  dueDate: invoice.due_date
                    ? new Date(invoice.due_date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Dar_es_Salaam" })
                    : null,
                  windowLabel: null,
                  paymentInstructions,
                })
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-green-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-green-700"
            >
              Send on WhatsApp
            </a>
          )}
          <a
            href={`/print/invoices/${invoice.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:bg-zinc-50"
          >
            Print (A4)
          </a>
          <a
            href={`/print/invoices/${invoice.id}/thermal`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:bg-zinc-50"
          >
            Print (Thermal)
          </a>
          <a
            href={`/api/invoices/${invoice.id}/pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:bg-zinc-50"
          >
            Download PDF
          </a>
          {canCancel && (
            <button
              onClick={onCancel}
              disabled={cancelling}
              className="rounded border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              {cancelling ? "Cancelling..." : "Cancel"}
            </button>
          )}
        </div>
      </div>
      {convertError && (
        <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          {convertError}
        </p>
      )}
      {cancelError && (
        <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          {cancelError}
        </p>
      )}

      <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div>
            <p className="text-xs text-zinc-500">Status</p>
            <PaymentStatusBadge status={invoice.payment_status} />
          </div>
          <div>
            <p className="text-xs text-zinc-500">Total</p>
            <p className="font-medium">{fmt(invoice.total_amount)}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">Paid</p>
            <p className="font-medium">{fmt(invoice.amount_paid)}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">Date</p>
            <p className="font-medium">{invoice.issue_date.slice(0, 10)}</p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-zinc-900">Items</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              <th className="py-2 pr-4">Description</th>
              <th className="py-2 pr-4 text-right">Quantity</th>
              <th className="py-2 pr-4 text-right">Price</th>
              <th className="py-2 pr-4 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item) => (
              <tr key={item.id} className="border-b border-zinc-100 last:border-0">
                <td className="py-2 pr-4">{item.description}</td>
                <td className="py-2 pr-4 text-right">{item.quantity}</td>
                <td className="py-2 pr-4 text-right">{fmt(item.unit_price)}</td>
                <td className="py-2 pr-4 text-right">{fmt(item.total)}</td>
              </tr>
            ))}
          </tbody>
          </table>
        </div>
      </div>

      {isPayable && (
        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold text-zinc-900">
            Payment History
          </h2>
          {invoice.payments.length === 0 ? (
            <p className="mb-4 text-sm text-zinc-500">No payments yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="mb-4 w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Method</th>
                  <th className="py-2 pr-4">Reference</th>
                  <th className="py-2 pr-4 text-right">Amount</th>
                  <th className="py-2 pr-4"></th>
                </tr>
              </thead>
              <tbody>
                {invoice.payments.map((p) => (
                  <tr key={p.id} className="border-b border-zinc-100 last:border-0">
                    <td className="py-2 pr-4">{p.paid_at.slice(0, 10)}</td>
                    <td className="py-2 pr-4">{p.method}</td>
                    <td className="py-2 pr-4">{p.reference ?? "-"}</td>
                    <td className="py-2 pr-4 text-right">{fmt(p.amount)}</td>
                    <td className="py-2 pr-4 text-right">
                      <a
                        href={`/print/receipts/${invoice.id}/${p.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mr-2 text-xs font-medium text-zinc-900 underline"
                      >
                        Print Receipt
                      </a>
                      <a
                        href={`/api/invoices/${invoice.id}/payments/${p.id}/receipt`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-medium text-zinc-900 underline"
                      >
                        PDF
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
          )}

          {canPay && (
            <form onSubmit={onPay} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Amount"
                inputMode="decimal"
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Reference (optional)"
                className="rounded border border-zinc-300 px-2 py-1.5 text-sm"
              />
              <button
                type="submit"
                disabled={paying}
                className="rounded-lg bg-brand-blue px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-blue-dark disabled:opacity-50"
              >
                {paying ? "Recording..." : "Record Payment"}
              </button>
            </form>
          )}
          {payError && (
            <p className="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
              {payError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
