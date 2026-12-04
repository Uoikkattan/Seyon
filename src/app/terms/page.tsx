import Link from "next/link";
import { Confirm, Points, PolicyPage, Section, policyMetadata } from "@/components/legal/PolicyPage";

export const metadata = policyMetadata(
  "Terms & Conditions",
  "The terms for using the SEYON website, ordering and requesting custom stitching.",
  "/terms",
);

export default function TermsPage() {
  return (
    <PolicyPage title="Terms & Conditions" intro="The terms that apply when you use this website or order from us.">
      <Section title="About these terms">
        <p>
          The website is run by <Confirm>registered business name, registration and tax numbers</Confirm>.
          Effective date: <Confirm>date these terms take effect</Confirm>.
        </p>
      </Section>

      <Section title="Your account">
        <p>Give accurate details, keep your password private and tell us if you think someone else has used your account.</p>
      </Section>

      <Section title="Products and prices">
        <Points>
          <li>Handmade and fabric items can differ slightly from photographs in colour, texture and finish.</li>
          <li>Prices are shown in Indian rupees. Taxes: <Confirm>whether prices include GST or other taxes</Confirm>.</li>
          <li>Items marked as sample designs are illustrations and cannot be bought.</li>
        </Points>
      </Section>

      <Section title="Orders and payment">
        <Points>
          <li>Payments are processed by Razorpay.</li>
          <li>An order waiting for payment can be cancelled from your account, and may be cancelled automatically if payment is not completed in time.</li>
          <li>We may be unable to accept an order, for example if an item is out of stock or a price is shown wrongly. <Confirm>how and when an order is treated as accepted</Confirm>.</li>
        </Points>
      </Section>

      <Section title="Custom stitching">
        <p>
          Sending a custom stitching enquiry is not an order. Design, price, measurements, fabric and timing are
          agreed with you separately. <Confirm>advance payment, alteration and cancellation terms for custom work</Confirm>.
        </p>
      </Section>

      <Section title="Content">
        <p>
          Reviews must be honest and your own, and are checked before publication. By uploading a reference image
          you confirm that you may share it with us. <Confirm>ownership of the website content and of custom designs</Confirm>.
        </p>
      </Section>

      <Section title="Delivery, returns and privacy">
        <p>
          See the <Link href="/shipping" className="text-wine underline underline-offset-4">Shipping Policy</Link>,{" "}
          <Link href="/returns" className="text-wine underline underline-offset-4">Returns &amp; Refunds</Link> and{" "}
          <Link href="/privacy" className="text-wine underline underline-offset-4">Privacy Policy</Link>.
        </p>
      </Section>

      <Section title="Liability and disputes">
        <p>
          Nothing in these terms removes rights you have under consumer law. <Confirm>limits of liability, governing law and place of jurisdiction, after legal review</Confirm>.
        </p>
      </Section>
    </PolicyPage>
  );
}
