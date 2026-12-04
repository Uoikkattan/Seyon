"use client";

import { useSettings } from "@/context/SettingsContext";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { submitCustomStitchingEnquiry } from "@/app/enquiries/actions";
import {
  buildCustomStitchingWhatsAppMessage,
  buildWhatsAppUrl,
  sanitizePhoneDigits,
} from "@/lib/site-config";
import { REFERENCE_MAX_BYTES } from "@/lib/reference-image";

interface FormErrors {
  fullName?: string;
  whatsappNumber?: string;
  clothingCategory?: string;
  designDescription?: string;
  preferredSize?: string;
  deliveryDate?: string;
  referenceImage?: string;
}

const clothingCategories = [
  "Designer Blouse",
  "Embroidery Design",
  "Traditional Wear",
  "Custom Outfit / Dress",
  "Saree-Related Design / Conversion",
] as const;

const sizeOptions = [
  "Custom Measurements",
  "XS (32)",
  "S (34)",
  "M (36)",
  "L (38)",
  "XL (40)",
] as const;

export function CustomStitchingForm() {
  const settings = useSettings();
  const [fullName, setFullName] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [clothingCategory, setClothingCategory] = useState<string>(
    clothingCategories[0]
  );
  const [designDescription, setDesignDescription] = useState("");
  const [preferredSize, setPreferredSize] = useState<string>(sizeOptions[0]);
  const [measurements, setMeasurements] = useState("");
  const [preferredColor, setPreferredColor] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const referenceFileName = referenceFile?.name ?? "";
  const [referencePreviewUrl, setReferencePreviewUrl] = useState<string | null>(
    null
  );

  const [errors, setErrors] = useState<FormErrors>({});
  const [submittedSummary, setSubmittedSummary] = useState<{
    fullName: string;
    clothingCategory: string;
    preferredSize: string;
    deliveryDate: string;
    whatsappPreviewMessage: string;
    imageSent: boolean;
  } | null>(null);

  const handleImageChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      setReferenceFile(null);
      setReferencePreviewUrl(null);
      return;
    }
    // A rejected file must not leave an earlier one selected.
    const reject = (message: string) => {
      setErrors((prev) => ({ ...prev, referenceImage: message }));
      setReferenceFile(null);
      setReferencePreviewUrl(null);
      event.target.value = "";
    };

    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) return reject("Please upload a JPG, PNG, or WEBP image.");
    if (file.size > REFERENCE_MAX_BYTES) return reject("Reference image must be 4 MB or smaller.");

    setErrors((prev) => ({ ...prev, referenceImage: undefined }));
    setReferenceFile(file);

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setReferencePreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (fullName.trim().length < 2) {
      next.fullName = "Please enter your full name.";
    }
    const digits = sanitizePhoneDigits(whatsappNumber);
    if (digits.length < 10 || digits.length > 15) {
      next.whatsappNumber =
        "Please enter a valid 10 to 15 digit WhatsApp number.";
    }
    if (!clothingCategory) {
      next.clothingCategory = "Please select a clothing category.";
    }
    if (designDescription.trim().length < 15) {
      next.designDescription =
        "Please describe your design idea (at least 15 characters).";
    }
    if (!preferredSize) {
      next.preferredSize = "Please select a preferred size.";
    }
    if (!deliveryDate) {
      next.deliveryDate = "Please select your required delivery date.";
    } else {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const chosen = new Date(`${deliveryDate}T00:00:00`);
      if (chosen < today) {
        next.deliveryDate = "Delivery date cannot be in the past.";
      }
    }
    return next;
  };

  const [sending, setSending] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setSubmittedSummary(null);
      return;
    }

    setErrors({});
    setSubmitError("");
    setSending(true);
    const fd = new FormData();
    fd.set("fullName", fullName.trim());
    fd.set("whatsappNumber", whatsappNumber);
    fd.set("clothingCategory", clothingCategory);
    fd.set("designDescription", designDescription.trim());
    fd.set("preferredSize", preferredSize);
    fd.set("measurements", measurements.trim());
    fd.set("preferredColor", preferredColor.trim());
    fd.set("deliveryDate", deliveryDate);
    if (referenceFile) fd.set("referenceImage", referenceFile);
    try {
      const result = await submitCustomStitchingEnquiry(fd);
      if (!result.saved) {
        setSubmittedSummary(null);
        setSubmitError(result.message);
        return;
      }
    } catch {
      setSubmitError("Something went wrong. Please try again.");
      return;
    } finally {
      setSending(false);
    }
    const whatsappPreviewMessage = buildCustomStitchingWhatsAppMessage({
      fullName: fullName.trim(),
      whatsappNumber: whatsappNumber.trim(),
      clothingCategory,
      preferredSize,
      preferredColor: preferredColor.trim() || undefined,
      measurements: measurements.trim() || undefined,
      deliveryDate,
      designDescription: designDescription.trim(),
    });

    setSubmittedSummary({
      fullName: fullName.trim(),
      clothingCategory,
      preferredSize,
      deliveryDate,
      whatsappPreviewMessage,
      imageSent: referenceFile !== null,
    });
  };

  const directWhatsAppUrl = submittedSummary
    ? buildWhatsAppUrl(submittedSummary.whatsappPreviewMessage, settings.whatsappNumber)
    : null;

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="border border-beige bg-white p-6 sm:p-10 space-y-6"
    >
      <div className="border-b border-beige pb-5 space-y-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-wine">
          Bespoke Brief
        </p>
        <h2 className="font-serif text-3xl text-charcoal">
          Custom Stitching Request Form
        </h2>
        <p className="text-xs text-charcoal-muted">
          Your bespoke brief is saved securely for our Sewing Lab team. After
          submitting, you can also open a pre-filled WhatsApp summary.
        </p>
      </div>

      {submitError && (
        <p role="alert" className="border border-wine/35 bg-ivory-soft p-4 text-sm text-wine">
          {submitError}
        </p>
      )}

      {submittedSummary && (
        <div
          role="status"
          className="border border-wine/35 bg-ivory-soft p-5 space-y-3"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-wine">
            Request Received
          </p>
          <p className="text-sm text-charcoal">
            Thank you, <strong>{submittedSummary.fullName}</strong>. Your custom
            stitching brief for{" "}
            <strong>{submittedSummary.clothingCategory}</strong> (
            {submittedSummary.preferredSize}, target date{" "}
            {submittedSummary.deliveryDate}) has been
            saved{submittedSummary.imageSent ? " with your reference image" : ""}. The SEYON studio will contact you on WhatsApp.
          </p>
          {directWhatsAppUrl ? (
            <div className="space-y-1.5">
              <a
                href={directWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-wine px-5 py-2.5 text-xs font-medium uppercase tracking-[0.18em] text-ivory hover:bg-wine-deep"
              >
                Open Brief in WhatsApp ↗
              </a>
              <p className="text-[11px] text-charcoal-muted">
                Opening WhatsApp prepares this message; sending it is your
                action.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-charcoal-muted">
                A copy of your brief, if you would like to share it with us:
              </p>
              <pre className="whitespace-pre-wrap border border-beige bg-white p-3 font-sans text-xs text-charcoal">
                {submittedSummary.whatsappPreviewMessage}
              </pre>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {/* Full Name */}
        <div className="space-y-1.5">
          <label
            htmlFor="cs-full-name"
            className="block text-xs font-medium uppercase tracking-[0.18em] text-charcoal"
          >
            Full Name <span className="text-wine">*</span>
          </label>
          <input
            id="cs-full-name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            aria-invalid={Boolean(errors.fullName)}
            aria-describedby={errors.fullName ? "cs-full-name-error" : undefined}
            placeholder="Your full name"
            className="w-full border border-beige bg-ivory-soft/50 px-4 py-3 text-sm text-charcoal focus:border-wine focus:bg-white focus:outline-none"
          />
          {errors.fullName && (
            <p id="cs-full-name-error" className="text-xs text-wine">
              {errors.fullName}
            </p>
          )}
        </div>

        {/* WhatsApp Number */}
        <div className="space-y-1.5">
          <label
            htmlFor="cs-whatsapp"
            className="block text-xs font-medium uppercase tracking-[0.18em] text-charcoal"
          >
            WhatsApp Number <span className="text-wine">*</span>
          </label>
          <input
            id="cs-whatsapp"
            type="tel"
            required
            value={whatsappNumber}
            onChange={(e) => setWhatsappNumber(e.target.value)}
            aria-invalid={Boolean(errors.whatsappNumber)}
            aria-describedby={
              errors.whatsappNumber ? "cs-whatsapp-error" : undefined
            }
            placeholder="+91 ..."
            className="w-full border border-beige bg-ivory-soft/50 px-4 py-3 text-sm text-charcoal focus:border-wine focus:bg-white focus:outline-none"
          />
          {errors.whatsappNumber && (
            <p id="cs-whatsapp-error" className="text-xs text-wine">
              {errors.whatsappNumber}
            </p>
          )}
        </div>

        {/* Clothing Category */}
        <div className="space-y-1.5">
          <label
            htmlFor="cs-category"
            className="block text-xs font-medium uppercase tracking-[0.18em] text-charcoal"
          >
            Clothing Category <span className="text-wine">*</span>
          </label>
          <select
            id="cs-category"
            value={clothingCategory}
            onChange={(e) => setClothingCategory(e.target.value)}
            className="w-full border border-beige bg-ivory-soft/50 px-4 py-3 text-sm text-charcoal focus:border-wine focus:bg-white focus:outline-none"
          >
            {clothingCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        {/* Preferred Size */}
        <div className="space-y-1.5">
          <label
            htmlFor="cs-size"
            className="block text-xs font-medium uppercase tracking-[0.18em] text-charcoal"
          >
            Preferred Size <span className="text-wine">*</span>
          </label>
          <select
            id="cs-size"
            value={preferredSize}
            onChange={(e) => setPreferredSize(e.target.value)}
            className="w-full border border-beige bg-ivory-soft/50 px-4 py-3 text-sm text-charcoal focus:border-wine focus:bg-white focus:outline-none"
          >
            {sizeOptions.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>

        {/* Preferred Colour */}
        <div className="space-y-1.5">
          <label
            htmlFor="cs-colour"
            className="block text-xs font-medium uppercase tracking-[0.18em] text-charcoal"
          >
            Preferred Colour
          </label>
          <input
            id="cs-colour"
            type="text"
            value={preferredColor}
            onChange={(e) => setPreferredColor(e.target.value)}
            placeholder="e.g., Deep wine, Ivory silk, Saree border match"
            className="w-full border border-beige bg-ivory-soft/50 px-4 py-3 text-sm text-charcoal focus:border-wine focus:bg-white focus:outline-none"
          />
        </div>

        {/* Required Delivery Date */}
        <div className="space-y-1.5">
          <label
            htmlFor="cs-delivery-date"
            className="block text-xs font-medium uppercase tracking-[0.18em] text-charcoal"
          >
            Required Delivery Date <span className="text-wine">*</span>
          </label>
          <input
            id="cs-delivery-date"
            type="date"
            required
            value={deliveryDate}
            onChange={(e) => setDeliveryDate(e.target.value)}
            aria-invalid={Boolean(errors.deliveryDate)}
            aria-describedby={
              errors.deliveryDate ? "cs-delivery-date-error" : undefined
            }
            className="w-full border border-beige bg-ivory-soft/50 px-4 py-3 text-sm text-charcoal focus:border-wine focus:bg-white focus:outline-none"
          />
          {errors.deliveryDate && (
            <p id="cs-delivery-date-error" className="text-xs text-wine">
              {errors.deliveryDate}
            </p>
          )}
        </div>
      </div>

      {/* Measurements (Optional) */}
      <div className="space-y-1.5">
        <label
          htmlFor="cs-measurements"
          className="block text-xs font-medium uppercase tracking-[0.18em] text-charcoal"
        >
          Measurements (Optional)
        </label>
        <input
          id="cs-measurements"
          type="text"
          value={measurements}
          onChange={(e) => setMeasurements(e.target.value)}
          placeholder="e.g., Bust 36 in, Waist 30 in, Sleeve 10 in, Blouse Length 14.5 in"
          className="w-full border border-beige bg-ivory-soft/50 px-4 py-3 text-sm text-charcoal focus:border-wine focus:bg-white focus:outline-none"
        />
      </div>

      {/* Design Description */}
      <div className="space-y-1.5">
        <label
          htmlFor="cs-description"
          className="block text-xs font-medium uppercase tracking-[0.18em] text-charcoal"
        >
          Design Description <span className="text-wine">*</span>
        </label>
        <textarea
          id="cs-description"
          rows={4}
          required
          value={designDescription}
          onChange={(e) => setDesignDescription(e.target.value)}
          aria-invalid={Boolean(errors.designDescription)}
          aria-describedby={
            errors.designDescription ? "cs-description-error" : undefined
          }
          placeholder="Share neckline style, sleeve length, embroidery details, saree pairing, or silhouette inspiration..."
          className="w-full border border-beige bg-ivory-soft/50 px-4 py-3 text-sm text-charcoal focus:border-wine focus:bg-white focus:outline-none"
        />
        {errors.designDescription && (
          <p id="cs-description-error" className="text-xs text-wine">
            {errors.designDescription}
          </p>
        )}
      </div>

      {/* Reference Image Upload */}
      <div className="space-y-2">
        <label
          htmlFor="cs-reference-image"
          className="block text-xs font-medium uppercase tracking-[0.18em] text-charcoal"
        >
          Reference Design Image (Optional, JPG/PNG/WEBP up to 4 MB)
        </label>
        <input
          id="cs-reference-image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleImageChange}
          className="block w-full border border-dashed border-beige-muted bg-ivory-soft/60 px-4 py-3 text-xs text-charcoal-muted file:mr-4 file:border-0 file:bg-wine file:px-4 file:py-2 file:text-[11px] file:font-medium file:uppercase file:tracking-[0.18em] file:text-ivory hover:file:bg-wine-deep"
        />
        {errors.referenceImage && (
          <p className="text-xs text-wine">{errors.referenceImage}</p>
        )}
        {referencePreviewUrl && (
          <div className="mt-3 flex items-center gap-4 border border-beige bg-ivory-soft p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={referencePreviewUrl}
              alt={`Uploaded reference preview: ${referenceFileName}`}
              className="h-20 w-20 object-cover border border-beige"
            />
            <div className="text-xs">
              <p className="font-medium text-charcoal">{referenceFileName}</p>
              <p className="text-charcoal-muted">
                Sent privately with your request; only SEYON staff can view it.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-3 border-t border-beige pt-6 sm:flex-row sm:items-center">
        <button
          type="submit"
          disabled={sending}
          className="bg-wine px-7 py-4 text-xs font-medium uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-wine-deep cursor-pointer disabled:opacity-60"
        >
          {sending ? "Sending…" : "Submit Custom Stitching Request"}
        </button>

        {directWhatsAppUrl ? (
          <a
            href={directWhatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center border border-wine bg-ivory-soft px-6 py-4 text-xs font-medium uppercase tracking-[0.2em] text-wine transition-colors hover:bg-wine hover:text-ivory"
          >
            Enquire on WhatsApp ↗
          </a>
        ) : (
          <a
            href={settings.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center border border-charcoal/25 bg-ivory-soft px-6 py-4 text-xs font-medium uppercase tracking-[0.2em] text-charcoal transition-colors hover:border-wine hover:text-wine"
          >
            Share on {settings.instagramHandle} ↗
          </a>
        )}
      </div>
    </form>
  );
}
