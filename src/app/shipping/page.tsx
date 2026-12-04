import { Confirm, Points, PolicyPage, Section, policyMetadata } from "@/components/legal/PolicyPage";

export const metadata = policyMetadata(
  "Shipping Policy",
  "How SEYON orders are prepared and delivered.",
  "/shipping",
);

export default function ShippingPage() {
  return (
    <PolicyPage title="Shipping Policy" intro="How orders are prepared and sent to you.">
      <Section title="Where we deliver">
        <p><Confirm>delivery areas, and whether international orders are accepted</Confirm>.</p>
      </Section>

      <Section title="Preparation and delivery time">
        <Points>
          <li>Ready items: <Confirm>days to dispatch and expected delivery time</Confirm>.</li>
          <li>Custom stitched items: the timeline is agreed with you before work begins.</li>
        </Points>
      </Section>

      <Section title="Shipping charges">
        <p>
          The online checkout does not currently add a shipping charge to the order total.{" "}
          <Confirm>whether delivery is free, or how and when charges are collected</Confirm>.
        </p>
      </Section>

      <Section title="Following your order">
        <p>
          Your account shows the status of each order. Tracking details: <Confirm>courier partners and how tracking numbers are shared</Confirm>.
        </p>
      </Section>

      <Section title="Delays, damage and wrong addresses">
        <p>
          Please check your delivery address before ordering, and contact us quickly if a parcel is late, damaged
          or incorrect. <Confirm>time limit for reporting damage, and who pays for re-delivery</Confirm>.
        </p>
      </Section>
    </PolicyPage>
  );
}
