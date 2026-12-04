"use client";

import { useFormStatus } from "react-dom";
import { dangerBtn } from "@/components/admin/ui";

export function CancelOrderButton({ orderNumber }: { orderNumber: string }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      onClick={(e) => {
        if (
          !window.confirm(
            `Cancel pending order ${orderNumber}? This action cannot be undone.`
          )
        ) {
          e.preventDefault();
        }
      }}
      className={`${dangerBtn} px-3 py-1 text-[10px] disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      {pending ? "Cancelling…" : "Cancel order"}
    </button>
  );
}
