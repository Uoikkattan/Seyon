"use client";

import { useState, type FormEvent } from "react";
import { submitContactEnquiry } from "@/app/enquiries/actions";

interface ContactErrors {
  name?: string;
  contact?: string;
  message?: string;
}

export function ContactForm() {
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [subject, setSubject] = useState("General Studio Enquiry");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<ContactErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next: ContactErrors = {};

    if (name.trim().length < 2) {
      next.name = "Please enter your name.";
    }
    if (contact.trim().length < 5) {
      next.contact = "Please provide an email address or WhatsApp number.";
    }
    if (message.trim().length < 10) {
      next.message = "Please enter a brief message (at least 10 characters).";
    }

    if (Object.keys(next).length > 0) {
      setErrors(next);
      setSubmitted(false);
      return;
    }

    setErrors({});
    setSubmitError("");
    setSending(true);
    const fd = new FormData();
    fd.set("name", name.trim());
    fd.set("contact", contact.trim());
    fd.set("subject", subject);
    fd.set("message", message.trim());
    try {
      const result = await submitContactEnquiry(fd);
      if (result.saved) {
        setSubmitted(true);
        setMessage("");
      } else {
        setSubmitted(false);
        setSubmitError(result.message);
      }
    } catch {
      setSubmitError("Something went wrong. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="border border-beige bg-white p-6 sm:p-10 space-y-6"
    >
      <div className="border-b border-beige pb-4 space-y-1">
        <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-wine">
          Studio Message
        </p>
        <h2 className="font-serif text-3xl text-charcoal">
          Send an Enquiry
        </h2>
      </div>

      {submitted && (
        <div
          role="status"
          className="border border-wine/35 bg-ivory-soft p-4 text-sm text-charcoal"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-wine">
            Enquiry Received
          </p>
          <p className="mt-1 text-xs leading-relaxed text-charcoal-muted">
            Thank you, <strong>{name.trim()}</strong>. Your message has reached
            the SEYON studio and we will reply using the details you shared.
          </p>
        </div>
      )}
      {submitError && (
        <p role="alert" className="border border-wine/35 bg-ivory-soft p-4 text-sm text-wine">
          {submitError}
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="contact-name"
            className="block text-xs font-medium uppercase tracking-[0.18em] text-charcoal"
          >
            Your Name <span className="text-wine">*</span>
          </label>
          <input
            id="contact-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={Boolean(errors.name)}
            placeholder="Your full name"
            className="w-full border border-beige bg-ivory-soft/50 px-4 py-3 text-sm text-charcoal focus:border-wine focus:bg-white focus:outline-none"
          />
          {errors.name && <p className="text-xs text-wine">{errors.name}</p>}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="contact-info"
            className="block text-xs font-medium uppercase tracking-[0.18em] text-charcoal"
          >
            Email or WhatsApp <span className="text-wine">*</span>
          </label>
          <input
            id="contact-info"
            type="text"
            required
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            aria-invalid={Boolean(errors.contact)}
            placeholder="Email or phone number"
            className="w-full border border-beige bg-ivory-soft/50 px-4 py-3 text-sm text-charcoal focus:border-wine focus:bg-white focus:outline-none"
          />
          {errors.contact && (
            <p className="text-xs text-wine">{errors.contact}</p>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="contact-subject"
          className="block text-xs font-medium uppercase tracking-[0.18em] text-charcoal"
        >
          Enquiry Topic
        </label>
        <select
          id="contact-subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className="w-full border border-beige bg-ivory-soft/50 px-4 py-3 text-sm text-charcoal focus:border-wine focus:bg-white focus:outline-none"
        >
          <option value="General Studio Enquiry">General Studio Enquiry</option>
          <option value="Designer Blouse Consultation">
            Designer Blouse Consultation
          </option>
          <option value="Embroidery & Saree Pairing">
            Embroidery &amp; Saree Pairing
          </option>
          <option value="Custom Outfit Timeline">Custom Outfit Timeline</option>
        </select>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="contact-message"
          className="block text-xs font-medium uppercase tracking-[0.18em] text-charcoal"
        >
          Message <span className="text-wine">*</span>
        </label>
        <textarea
          id="contact-message"
          rows={4}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          aria-invalid={Boolean(errors.message)}
          placeholder="Tell us how our Sewing Lab can help..."
          className="w-full border border-beige bg-ivory-soft/50 px-4 py-3 text-sm text-charcoal focus:border-wine focus:bg-white focus:outline-none"
        />
        {errors.message && (
          <p className="text-xs text-wine">{errors.message}</p>
        )}
      </div>

      <button
        type="submit"
        disabled={sending}
        className="bg-wine px-7 py-4 text-xs font-medium uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-wine-deep cursor-pointer disabled:opacity-60"
      >
        {sending ? "Sending…" : "Send Studio Enquiry"}
      </button>
    </form>
  );
}
