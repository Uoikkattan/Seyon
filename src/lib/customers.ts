/** Row returned by public.admin_list_customers (migration 12). Never contains credentials. */
export interface CustomerRow {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  created_at: string;
  email_confirmed_at: string | null;
  last_sign_in_at: string | null;
  banned_until: string | null;
  order_count: number | string;
  paid_total_inr: number | string;
  total_count: number | string;
}

export function accountStatus(c: Pick<CustomerRow, "banned_until" | "email_confirmed_at">, now = Date.now()): string {
  if (c.banned_until && new Date(c.banned_until).getTime() > now) return "Suspended";
  return c.email_confirmed_at ? "Active" : "E-mail not confirmed";
}
