"use client";

import { useState } from "react";
import { buildProductDescription } from "@/lib/product-description";
import { Field, fieldClass } from "@/components/admin/ui";

export function ProductDescriptionField({
  initialValue,
  photoEvidence = [],
}: {
  initialValue: string;
  photoEvidence?: string[];
}) {
  const [value, setValue] = useState(initialValue);
  const [generated, setGenerated] = useState(false);

  const generate = () => {
    const form = document.getElementById("product-form") as HTMLFormElement | null;
    const data = form ? new FormData(form) : null;
    const category = form?.querySelector<HTMLSelectElement>("[name=categoryId]")?.selectedOptions[0]?.textContent ?? "";
    const colors = String(data?.get("colors") ?? "").split(/\r?\n/).map((line) => line.replace(/\s*#[0-9a-f]{6}\s*$/i, "").trim()).filter(Boolean);
    const sizes = String(data?.get("sizes") ?? "").split(",").map((size) => size.trim()).filter(Boolean);
    setValue(buildProductDescription({
      name: String(data?.get("name") ?? ""),
      category,
      shortDescription: String(data?.get("shortDescription") ?? ""),
      colors,
      sizes,
      customizationInfo: String(data?.get("customizationInfo") ?? ""),
      photoEvidence,
    }));
    setGenerated(true);
  };

  return (
    <Field
      label="Full description"
      htmlFor="description"
      hint="Optional. Leave blank or generate an editable draft from verified catalogue details."
    >
      <textarea
        id="description"
        name="description"
        rows={7}
        maxLength={5000}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setGenerated(false);
        }}
        className={fieldClass}
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={generate}
          className="border border-wine bg-ivory-soft px-4 py-2 text-[10px] font-medium uppercase tracking-[0.18em] text-wine transition-colors hover:bg-wine hover:text-ivory"
        >
          {generated ? "Regenerate verified draft" : "Generate verified draft"}
        </button>
        <span className="text-[11px] text-charcoal-muted">Review and edit before saving.</span>
      </div>
    </Field>
  );
}
