import { Confirm, Points, PolicyPage, Section, policyMetadata } from "@/components/legal/PolicyPage";

export const metadata = policyMetadata(
  "Returns & Refunds",
  "Cancellations, returns, exchanges and refunds for SEYON orders.",
  "/returns",
);

export default function ReturnsPage() {
  return (
    <PolicyPage title="Returns & Refunds" intro="Cancelling an order, returning an item and getting money back.">
      <Section title="Cancelling an order">
        <Points>
          <li>While an order is waiting for payment you can cancel it from your account.</li>
          <li>After payment, contact us. <Confirm>until when a paid order can be cancelled, and any deduction</Confirm>.</li>
        </Points>
      </Section>

      <Section title="Returns and exchanges">
        <Points>
          <li>Ready items: <Confirm>whether returns or exchanges are accepted, the time limit and the required condition</Confirm>.</li>
          <li>Custom stitched or altered items: <Confirm>return and alteration terms for made-to-measure work</Confirm>.</li>
          <li>Return delivery cost: <Confirm>who pays</Confirm>.</li>
        </Points>
      </Section>

      <Section title="Damaged or incorrect items">
        <p>
          Contact us with your order number and photographs. <Confirm>time limit for reporting and the remedy offered</Confirm>.
        </p>
      </Section>

      <Section title="Refunds">
        <p>
          Refunds are reviewed and started by our team; they are not automatic. When order e-mails are switched
          on, we e-mail you as a refund is started and completed. <Confirm>refund method and how long it normally takes to arrive</Confirm>.
        </p>
        <p>This policy does not remove rights you have under consumer law.</p>
      </Section>
    </PolicyPage>
  );
}
