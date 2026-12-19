"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import type { CatalogProduct } from "@/data/catalog";
import { formatProductPrice } from "@/data/catalog";
import { submitCustomStitchingEnquiry } from "@/app/enquiries/actions";

type StepKey = "occasion" | "outfit" | "colour" | "style" | "details";
type PreferenceKey = StepKey | "sleeve" | "neckline" | "embroidery" | "budget" | "requirements";
type Answers = Record<StepKey, string> & {
  sleeve: string;
  neckline: string;
  embroidery: string;
  budget: string;
  requirements: string;
};

const steps: { key: StepKey; number: string; eyebrow: string; title: string; description: string }[] = [
  { key: "occasion", number: "01", eyebrow: "The setting", title: "Where will your style take you?", description: "Begin with the moment you are dressing for." },
  { key: "outfit", number: "02", eyebrow: "The silhouette", title: "What are you drawn to?", description: "Choose the form you want to make your own." },
  { key: "colour", number: "03", eyebrow: "The palette", title: "Which colour feels like you?", description: "Select a mood, shade, or leave space for discovery." },
  { key: "style", number: "04", eyebrow: "The expression", title: "How should it feel?", description: "A little direction helps us curate with intention." },
  { key: "details", number: "05", eyebrow: "The finishing touch", title: "Tell us what matters", description: "Optional details for a more personal edit." },
];

const choices: Record<StepKey, { label: string; value: string; image?: string; note?: string }[]> = {
  occasion: [
    { label: "Wedding", value: "wedding", image: "/images/products/seyon-turquoise-embroidered-saree.jpeg", note: "A day to remember" },
    { label: "Reception", value: "reception", image: "/images/products/seyon-black-red-bow-dress.jpeg", note: "After-dark elegance" },
    { label: "Engagement", value: "engagement", image: "/images/products/seyon-pink-gold-embroidered-blouse.jpeg", note: "A new beginning" },
    { label: "Festival", value: "festival", image: "/images/products/seyon-purple-dash-kurta.jpeg", note: "Colour and celebration" },
    { label: "Party", value: "party", image: "/images/products/seyon-red-black-coordinated-look.jpeg", note: "Make an entrance" },
    { label: "Office", value: "office", image: "/images/products/seyon-lime-paisley-blouse.jpeg", note: "Quiet confidence" },
    { label: "Casual", value: "casual", note: "Effortless, every day" },
    { label: "Custom occasion", value: "custom", note: "Something entirely yours" },
  ],
  outfit: [
    { label: "Saree", value: "saree", image: "/images/products/seyon-turquoise-embroidered-saree.jpeg" },
    { label: "Designer blouse", value: "blouse", image: "/images/products/seyon-pink-gold-embroidered-blouse.jpeg" },
    { label: "Kurti", value: "kurti", image: "/images/products/seyon-purple-dash-kurta.jpeg" },
    { label: "Custom outfit", value: "custom outfit", image: "/images/products/seyon-black-red-bow-dress.jpeg" },
    { label: "Traditional wear", value: "traditional", image: "/images/products/seyon-red-black-coordinated-look.jpeg" },
  ],
  colour: [
    { label: "Red", value: "red" }, { label: "Pink", value: "pink" }, { label: "Purple", value: "purple" },
    { label: "Green", value: "green" }, { label: "Blue", value: "blue" }, { label: "Black", value: "black" },
    { label: "Gold", value: "gold" }, { label: "Pastel", value: "pastel" }, { label: "No preference", value: "no preference" },
  ],
  style: [
    { label: "Minimal and elegant", value: "minimal" }, { label: "Traditional", value: "traditional" },
    { label: "Modern", value: "modern" }, { label: "Embroidery focused", value: "embroidery" },
    { label: "Royal and festive", value: "royal" }, { label: "Custom style", value: "custom" },
  ],
  details: [],
};

const initialAnswers: Answers = {
  occasion: "", outfit: "", colour: "", style: "", details: "",
  sleeve: "", neckline: "", embroidery: "", budget: "", requirements: "",
};

function scoreProduct(product: CatalogProduct, answers: Answers) {
  const haystack = [product.name, product.categoryName, product.shortDescription, product.description, product.customizationInfo, ...product.colors.map((color) => color.name)].join(" ").toLowerCase();
  let score = 0;
  const add = (value: string, points: number) => { if (value && haystack.includes(value.toLowerCase())) score += points; };
  add(answers.outfit, 5);
  add(answers.colour, 4);
  add(answers.style, 3);
  add(answers.occasion, 2);
  if (answers.style === "embroidery" && haystack.includes("embroid")) score += 3;
  return score;
}

function ChoiceCard({ choice, selected, onSelect, visual = false }: { choice: (typeof choices)[StepKey][number]; selected: boolean; onSelect: () => void; visual?: boolean }) {
  return (
    <button type="button" onClick={onSelect} aria-pressed={selected} className={`group relative overflow-hidden border text-left transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-wine ${selected ? "border-wine bg-wine text-ivory shadow-[0_10px_30px_rgba(72,43,54,0.12)]" : "border-beige bg-white text-charcoal hover:-translate-y-0.5 hover:border-wine/60"}`}>
      {visual && choice.image && <div className="relative aspect-[4/3] overflow-hidden bg-ivory-soft"><Image src={choice.image} alt="" fill sizes="(max-width: 640px) 50vw, 25vw" className="object-cover transition-transform duration-500 group-hover:scale-[1.03]" /></div>}
      <span className="block p-4 sm:p-5">
        <span className="flex items-center justify-between gap-3"><span className="font-serif text-xl sm:text-2xl">{choice.label}</span><span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] ${selected ? "border-ivory bg-ivory text-wine" : "border-beige-muted"}`}>{selected ? "✓" : ""}</span></span>
        {choice.note && <span className={`mt-1 block text-[10px] uppercase tracking-[0.16em] ${selected ? "text-ivory/70" : "text-charcoal-muted"}`}>{choice.note}</span>}
      </span>
    </button>
  );
}

export function StyleStudioExperience({ products }: { products: CatalogProduct[] }) {
  const [stepIndex, setStepIndex] = useState(-1);
  const [answers, setAnswers] = useState<Answers>(initialAnswers);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [sending, setSending] = useState(false);
  const [contact, setContact] = useState({ name: "", phone: "" });

  const results = useMemo(() => [...products].sort((a, b) => scoreProduct(b, answers) - scoreProduct(a, answers)).slice(0, 6), [products, answers]);
  const step = steps[stepIndex];
  const selectedLabel = (key: StepKey) => choices[key].find((choice) => choice.value === answers[key])?.label ?? answers[key];
  const setAnswer = (key: PreferenceKey, value: string) => setAnswers((current) => ({ ...current, [key]: value }));

  const begin = () => { setStepIndex(0); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const next = () => { if (stepIndex < steps.length - 1) setStepIndex((index) => index + 1); else setStepIndex(5); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const back = () => { if (stepIndex > 0) setStepIndex((index) => index - 1); else setStepIndex(-1); };

  async function submitEnquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSubmitError("");
    if (!contact.name.trim() || !/^\+?[0-9 ()-]{10,18}$/.test(contact.phone.trim())) { setSubmitError("Please add your name and a valid phone number."); return; }
    setSending(true);
    const formData = new FormData();
    formData.set("fullName", contact.name.trim()); formData.set("whatsappNumber", contact.phone.trim());
    formData.set("clothingCategory", selectedLabel("outfit") || "Custom outfit");
    formData.set("preferredSize", "Custom consultation"); formData.set("preferredColor", selectedLabel("colour"));
    formData.set("designDescription", `Style Studio selection — ${selectedLabel("occasion")}, ${selectedLabel("style")}. ${answers.requirements}`.slice(0, 3000));
    formData.set("measurements", [answers.sleeve && `Sleeves: ${answers.sleeve}`, answers.neckline && `Neckline: ${answers.neckline}`, answers.embroidery && `Embroidery: ${answers.embroidery}`, answers.budget && `Budget: ${answers.budget}`].filter(Boolean).join("; "));
    const result = await submitCustomStitchingEnquiry(formData).catch(() => ({ saved: false as const, message: "Something went wrong. Please try again." }));
    setSending(false); if (!result.saved) { setSubmitError(result.message); return; } setSubmitted(true);
  }

  if (stepIndex === -1) return <StudioIntro onBegin={begin} />;
  if (stepIndex === 5) return <StudioResults results={results} selectedLabel={selectedLabel} onBack={back} contact={contact} setContact={setContact} onSubmit={submitEnquiry} sending={sending} submitted={submitted} submitError={submitError} />;

  return (
    <main className="bg-ivory">
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6 lg:px-8 lg:pt-16">
        <div className="mb-10 flex items-center justify-between gap-6 border-b border-beige pb-5"><span className="text-[10px] font-medium uppercase tracking-[0.24em] text-wine">Style Studio / {step.number}</span><span className="text-xs text-charcoal-muted">{stepIndex + 1} of {steps.length}</span></div>
        <div className="mb-10 grid gap-8 lg:grid-cols-[1fr_2fr] lg:items-end"><div><p className="mb-3 text-[10px] uppercase tracking-[0.24em] text-wine">{step.eyebrow}</p><h1 className="max-w-xl font-serif text-4xl leading-[0.98] text-charcoal sm:text-6xl">{step.title}</h1></div><p className="max-w-sm text-sm leading-relaxed text-charcoal-muted">{step.description}</p></div>
        <div className={`grid gap-3 sm:gap-4 ${step.key === "colour" || step.key === "style" ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 lg:grid-cols-4"}`}>
          {choices[step.key].map((choice) => <ChoiceCard key={choice.value} choice={choice} selected={answers[step.key] === choice.value} onSelect={() => setAnswer(step.key, choice.value)} visual={step.key === "occasion" || step.key === "outfit"} />)}
        </div>
        {step.key === "details" && <DetailsFields answers={answers} setAnswer={setAnswer} />}
        <div className="mt-12 flex items-center justify-between border-t border-beige pt-5"><button type="button" onClick={back} className="text-xs uppercase tracking-[0.2em] text-charcoal-muted hover:text-wine">← Back</button><button type="button" onClick={next} disabled={step.key !== "details" && !answers[step.key]} className="bg-wine px-6 py-3 text-xs uppercase tracking-[0.2em] text-ivory transition-colors hover:bg-wine-deep disabled:cursor-not-allowed disabled:opacity-35">{step.key === "details" ? "See My Selection" : "Continue"} <span aria-hidden="true">→</span></button></div>
      </div>
    </main>
  );
}

function StudioIntro({ onBegin }: { onBegin: () => void }) {
  return <main className="bg-ivory"><section className="relative overflow-hidden border-b border-beige bg-wine text-ivory"><div className="absolute inset-0 opacity-20" style={{ backgroundImage: "url('/images/products/seyon-turquoise-embroidered-saree.jpeg')", backgroundSize: "cover", backgroundPosition: "center" }} /><div className="relative mx-auto grid min-h-[650px] max-w-7xl items-end gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:px-8 lg:py-24"><div className="max-w-3xl"><p className="mb-6 text-[10px] uppercase tracking-[0.34em] text-beige">SEYON / Style Studio</p><h1 className="font-serif text-6xl leading-[0.88] sm:text-8xl lg:text-[9.5rem]">Your occasion.<br /><em className="font-normal text-beige">Your style.</em></h1><p className="mt-8 max-w-md text-sm leading-relaxed text-ivory/75 sm:text-base">Discover designs that reflect your personality. Explore curated outfits and create a look that feels uniquely yours.</p><button type="button" onClick={onBegin} className="mt-9 bg-ivory px-7 py-4 text-xs font-medium uppercase tracking-[0.22em] text-wine transition-colors hover:bg-beige">Discover My Style <span aria-hidden="true">→</span></button></div><div className="hidden self-center border-l border-ivory/25 pl-8 lg:block"><p className="font-serif text-4xl leading-tight">A considered edit, shaped around the way you want to feel.</p><p className="mt-5 text-xs uppercase tracking-[0.18em] text-beige">Five quiet questions / one personal direction</p></div></div></section><section className="mx-auto grid max-w-7xl gap-6 px-4 py-12 text-sm text-charcoal-muted sm:grid-cols-3 sm:px-6 lg:px-8"><div><p className="mb-2 text-[10px] uppercase tracking-[0.22em] text-wine">01 / Discover</p><p>Start with your occasion, silhouette, and palette.</p></div><div><p className="mb-2 text-[10px] uppercase tracking-[0.22em] text-wine">02 / Curate</p><p>See a selection drawn from the current SEYON catalogue.</p></div><div><p className="mb-2 text-[10px] uppercase tracking-[0.22em] text-wine">03 / Create</p><p>Bring your direction to the Sewing Lab when you are ready.</p></div></section></main>;
}

function DetailsFields({ answers, setAnswer }: { answers: Answers; setAnswer: (key: PreferenceKey, value: string) => void }) {
  const field = (label: string, key: "sleeve" | "neckline" | "embroidery" | "budget", options: string[]) => <label className="block"><span className="mb-2 block text-[10px] uppercase tracking-[0.18em] text-charcoal-muted">{label}</span><select value={answers[key]} onChange={(event) => setAnswer(key, event.target.value)} className="w-full border border-beige bg-white px-4 py-3 text-sm text-charcoal focus:border-wine focus:outline-none"><option value="">No preference</option>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>;
  return <div className="mt-10 grid gap-5 border-t border-beige pt-8 sm:grid-cols-2">{field("Sleeve preference", "sleeve", ["Sleeveless", "Short", "Elbow length", "Full length"])}{field("Neckline preference", "neckline", ["Boat", "Round", "Sweetheart", "V-neck", "High neck"])}{field("Embroidery preference", "embroidery", ["None", "Light detail", "Statement work", "Open to ideas"])}{field("Budget range", "budget", ["Under ₹5,000", "₹5,000–₹10,000", "₹10,000–₹20,000", "Discuss with studio"])}<label className="block sm:col-span-2"><span className="mb-2 block text-[10px] uppercase tracking-[0.18em] text-charcoal-muted">Additional requirements <span className="normal-case tracking-normal">(optional)</span></span><textarea value={answers.requirements} onChange={(event) => setAnswer("requirements", event.target.value)} rows={4} maxLength={1000} placeholder="Anything you would like the studio to know?" className="w-full border border-beige bg-white px-4 py-3 text-sm text-charcoal placeholder:text-charcoal-muted/60 focus:border-wine focus:outline-none" /></label></div>;
}

function StudioResults({ results, selectedLabel, onBack, contact, setContact, onSubmit, sending, submitted, submitError }: { results: CatalogProduct[]; selectedLabel: (key: StepKey) => string; onBack: () => void; contact: { name: string; phone: string }; setContact: (value: { name: string; phone: string }) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; sending: boolean; submitted: boolean; submitError: string }) {
  return <main className="bg-ivory"><div className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6 lg:px-8 lg:pt-16"><div className="grid gap-10 border-b border-beige pb-12 lg:grid-cols-[0.8fr_1.2fr] lg:items-end"><div><p className="mb-4 text-[10px] uppercase tracking-[0.24em] text-wine">Your SEYON Style Selection</p><h1 className="font-serif text-5xl leading-none sm:text-7xl">Made for your<br /><em className="font-normal text-wine">next moment.</em></h1></div><div className="grid grid-cols-2 gap-x-8 gap-y-4 border-l border-beige pl-6 text-xs text-charcoal-muted sm:grid-cols-4"><Summary label="Occasion" value={selectedLabel("occasion")} /><Summary label="Outfit" value={selectedLabel("outfit")} /><Summary label="Colour" value={selectedLabel("colour")} /><Summary label="Style" value={selectedLabel("style")} /></div></div><p className="mt-10 max-w-xl text-sm leading-relaxed text-charcoal-muted">A considered edit from the current SEYON catalogue, matched to the preferences you shared. Every piece shown below is an existing catalogue reference.</p><div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{results.map((product) => <ProductResult key={product.id} product={product} />)}</div>{results.length === 0 && <p className="mt-8 border border-beige bg-white p-6 text-sm text-charcoal-muted">No catalogue references match this edit yet. Bring your direction to the studio and we will curate alternatives with you.</p>}<section className="mt-20 grid gap-10 border-t border-beige pt-12 lg:grid-cols-[0.8fr_1.2fr]"><div><p className="mb-3 text-[10px] uppercase tracking-[0.24em] text-wine">Bring Your Style to Life</p><h2 className="font-serif text-4xl leading-tight sm:text-5xl">Create your<br /><em className="font-normal text-wine">custom look.</em></h2><p className="mt-4 max-w-sm text-sm leading-relaxed text-charcoal-muted">Share this direction with the SEYON Sewing Lab for a styling or stitching consultation.</p></div>{submitted ? <div role="status" className="border border-wine/30 bg-white p-7"><p className="text-[10px] uppercase tracking-[0.22em] text-wine">Request received</p><p className="mt-4 font-serif text-3xl">Thank you, {contact.name}.</p><p className="mt-3 text-sm leading-relaxed text-charcoal-muted">Your style direction has been saved. The SEYON studio will follow up using the contact details you provided.</p></div> : <form onSubmit={onSubmit} className="border border-beige bg-white p-6 sm:p-8"><div className="grid gap-4 sm:grid-cols-2"><input required value={contact.name} onChange={(event) => setContact({ ...contact, name: event.target.value })} placeholder="Your name" aria-label="Your name" className="border-b border-beige px-1 py-3 text-sm outline-none focus:border-wine" /><input required value={contact.phone} onChange={(event) => setContact({ ...contact, phone: event.target.value })} placeholder="Phone number" aria-label="Phone number" className="border-b border-beige px-1 py-3 text-sm outline-none focus:border-wine" /></div>{submitError && <p role="alert" className="mt-4 text-xs text-wine">{submitError}</p>}<button type="submit" disabled={sending} className="mt-7 bg-wine px-6 py-3 text-xs uppercase tracking-[0.2em] text-ivory hover:bg-wine-deep disabled:opacity-50">{sending ? "Sending…" : "Send to the studio →"}</button><p className="mt-4 text-[11px] leading-relaxed text-charcoal-muted">Your details are used only to respond to this enquiry.</p></form>}</section><div className="mt-10 flex flex-wrap justify-between gap-4 border-t border-beige pt-5"><button type="button" onClick={onBack} className="text-xs uppercase tracking-[0.2em] text-charcoal-muted hover:text-wine">← Edit my answers</button><Link href="/collections" className="text-xs uppercase tracking-[0.2em] text-wine underline underline-offset-4">Browse all collections →</Link></div></div></main>;
}

function Summary({ label, value }: { label: string; value: string }) { return <div><p className="mb-1 text-[9px] uppercase tracking-[0.16em] text-charcoal-muted">{label}</p><p className="font-serif text-xl text-charcoal">{value || "Open"}</p></div>; }
function ProductResult({ product }: { product: CatalogProduct }) { const image = product.images.find((item) => item.frameVariant === "primary") ?? product.images[0]; return <article className="group border border-beige bg-white"><Link href={`/products/${product.slug}`} className="block"><div className="relative aspect-[4/5] overflow-hidden bg-ivory-soft">{image?.url ? <Image src={image.url} alt={image.alt} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover transition-transform duration-500 group-hover:scale-[1.02]" /> : <div className="flex h-full items-center justify-center p-8 text-center font-serif text-2xl text-wine/60">SEYON<br />Studio Reference</div>}</div><div className="p-5"><p className="text-[9px] uppercase tracking-[0.18em] text-wine">{product.categoryName}</p><h3 className="mt-2 font-serif text-2xl text-charcoal">{product.name}</h3><p className="mt-2 text-xs leading-relaxed text-charcoal-muted">{product.shortDescription}</p><p className="mt-4 text-xs font-medium uppercase tracking-[0.14em] text-charcoal">{formatProductPrice(product)}</p><span className="mt-4 inline-block text-[10px] uppercase tracking-[0.18em] text-wine underline underline-offset-4">View product →</span></div></Link></article>; }
