"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ghostBtn, primaryBtn } from "@/components/admin/ui";
import { PaymentPanel } from "@/components/checkout/PaymentPanel";

/**
 * Pays an EXISTING pending order. It never creates an order and never touches the
 * cart: the amount, ownership and pending status are re-validated on the server by
 * the same createRazorpayOrderAction / verifyRazorpayPaymentAction used at checkout.
 */
export function ResumePaymentClient({
  orderId,
  orderNumber,
  customer,
}: {
  orderId: string;
  orderNumber: string;
  customer: { name: string; email: string; phone: string };
}) {
  const router = useRouter();
  const [paid, setPaid] = useState(false);
  return (
    <div className="space-y-4">
      <PaymentPanel
        orderId={orderId}
        orderNumber={orderNumber}
        customer={customer}
        onPaid={() => setPaid(true)}
        onStartOver={() => router.push("/account")}
      />
      {paid && (
        <div className="flex flex-wrap gap-3">
          <Link href="/account" className={primaryBtn}>View Orders in My Account</Link>
          <Link href="/collections" className={ghostBtn}>Continue Shopping</Link>
        </div>
      )}
    </div>
  );
}
