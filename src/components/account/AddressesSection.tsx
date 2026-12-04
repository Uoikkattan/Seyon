"use client";

import { useRef, useState } from "react";
import {
  deleteAddressAction,
  saveAddressAction,
  setDefaultAddressAction,
} from "@/app/account/actions";
import { dangerBtn, Field, fieldClass, ghostBtn, primaryBtn } from "@/components/admin/ui";

export interface CustomerAddress {
  id: string;
  label: string;
  recipient_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  is_default: boolean;
}

interface AddressFormValues {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

const EMPTY_FORM: AddressFormValues = {
  id: "",
  label: "Home",
  recipientName: "",
  phone: "",
  line1: "",
  line2: "",
  city: "",
  state: "",
  postalCode: "",
  country: "India",
};

function toFormValues(a: CustomerAddress): AddressFormValues {
  return {
    id: a.id,
    label: a.label,
    recipientName: a.recipient_name,
    phone: a.phone,
    line1: a.line1,
    line2: a.line2 ?? "",
    city: a.city,
    state: a.state,
    postalCode: a.postal_code,
    country: a.country,
  };
}

export function AddressesSection({
  addresses,
  saved,
}: {
  addresses: CustomerAddress[];
  saved?: string;
}) {
  const [form, setForm] = useState<AddressFormValues>(EMPTY_FORM);
  const [prevAddresses, setPrevAddresses] = useState(addresses);
  const formRef = useRef<HTMLFormElement>(null);
  const labelInputRef = useRef<HTMLInputElement>(null);

  if (addresses !== prevAddresses) {
    setPrevAddresses(addresses);
    if (saved) {
      setForm(EMPTY_FORM);
    }
  }

  const isEditing = Boolean(form.id);

  function startEdit(address: CustomerAddress) {
    setForm(toFormValues(address));
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    labelInputRef.current?.focus();
  }

  function cancelEdit() {
    setForm(EMPTY_FORM);
  }

  function updateField<K extends keyof AddressFormValues>(key: K, value: AddressFormValues[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <section className="border border-beige bg-white p-6">
      <h2 className="font-serif text-2xl text-charcoal">Addresses</h2>
      {addresses.length === 0 ? (
        <p className="mt-3 text-sm text-charcoal-muted">No saved addresses yet.</p>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {addresses.map((a) => (
            <li
              key={a.id}
              className={`border p-4 text-sm text-charcoal ${
                form.id === a.id ? "border-wine bg-ivory-soft/50" : "border-beige"
              }`}
            >
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-wine">
                {a.label}
                {a.is_default ? " · Default" : ""}
              </p>
              <p className="mt-1 font-medium">{a.recipient_name}</p>
              <p className="text-charcoal-muted">
                {a.line1}
                {a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state} {a.postal_code}, {a.country}
              </p>
              <p className="text-charcoal-muted">{a.phone}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {!a.is_default && (
                  <form action={setDefaultAddressAction}>
                    <input type="hidden" name="id" value={a.id} />
                    <button type="submit" className={ghostBtn}>
                      Make default
                    </button>
                  </form>
                )}
                <button type="button" onClick={() => startEdit(a)} className={ghostBtn}>
                  Edit
                </button>
                <form action={deleteAddressAction}>
                  <input type="hidden" name="id" value={a.id} />
                  <button type="submit" className={dangerBtn}>
                    Remove
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-serif text-xl text-charcoal">
          {isEditing ? "Edit address" : "Add an address"}
        </h3>
        {isEditing && (
          <button type="button" onClick={cancelEdit} className={ghostBtn}>
            Cancel
          </button>
        )}
      </div>

      <form ref={formRef} action={saveAddressAction} className="mt-4 grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="id" value={form.id} />
        <Field label="Label" htmlFor="label">
          <input
            ref={labelInputRef}
            id="label"
            name="label"
            value={form.label}
            onChange={(e) => updateField("label", e.target.value)}
            maxLength={40}
            className={fieldClass}
          />
        </Field>
        <Field label="Recipient name" htmlFor="recipientName">
          <input
            id="recipientName"
            name="recipientName"
            required
            value={form.recipientName}
            onChange={(e) => updateField("recipientName", e.target.value)}
            maxLength={120}
            className={fieldClass}
          />
        </Field>
        <Field label="Phone" htmlFor="addrPhone">
          <input
            id="addrPhone"
            name="phone"
            required
            value={form.phone}
            onChange={(e) => updateField("phone", e.target.value)}
            maxLength={20}
            className={fieldClass}
          />
        </Field>
        <Field label="Address line 1" htmlFor="line1">
          <input
            id="line1"
            name="line1"
            required
            value={form.line1}
            onChange={(e) => updateField("line1", e.target.value)}
            maxLength={200}
            className={fieldClass}
          />
        </Field>
        <Field label="Address line 2" htmlFor="line2">
          <input
            id="line2"
            name="line2"
            value={form.line2}
            onChange={(e) => updateField("line2", e.target.value)}
            maxLength={200}
            className={fieldClass}
          />
        </Field>
        <Field label="City" htmlFor="city">
          <input
            id="city"
            name="city"
            required
            value={form.city}
            onChange={(e) => updateField("city", e.target.value)}
            maxLength={80}
            className={fieldClass}
          />
        </Field>
        <Field label="State" htmlFor="state">
          <input
            id="state"
            name="state"
            required
            value={form.state}
            onChange={(e) => updateField("state", e.target.value)}
            maxLength={80}
            className={fieldClass}
          />
        </Field>
        <Field label="Postal code" htmlFor="postalCode">
          <input
            id="postalCode"
            name="postalCode"
            required
            value={form.postalCode}
            onChange={(e) => updateField("postalCode", e.target.value)}
            maxLength={12}
            className={fieldClass}
          />
        </Field>
        <Field label="Country" htmlFor="country">
          <input
            id="country"
            name="country"
            value={form.country}
            onChange={(e) => updateField("country", e.target.value)}
            maxLength={60}
            className={fieldClass}
          />
        </Field>
        <div className="flex flex-wrap gap-3 sm:col-span-2">
          <button type="submit" className={primaryBtn}>
            {isEditing ? "Update address" : "Save address"}
          </button>
          {isEditing && (
            <button type="button" onClick={cancelEdit} className={ghostBtn}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
