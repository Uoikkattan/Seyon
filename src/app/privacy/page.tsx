import { Confirm, Points, PolicyPage, Section, policyMetadata } from "@/components/legal/PolicyPage";

export const metadata = policyMetadata(
  "Privacy Policy",
  "What information the SEYON website collects, why, and who processes it.",
  "/privacy",
);

export default function PrivacyPage() {
  return (
    <PolicyPage
      title="Privacy Policy"
      intro="What this website collects when you browse, enquire or order, and what it is used for."
    >
      <Section title="Who is responsible">
        <p>
          This website is run by <Confirm>registered business name, business type and any registration numbers</Confirm>.
          Effective date: <Confirm>date this policy takes effect</Confirm>.
        </p>
      </Section>

      <Section title="Information you give us">
        <Points>
          <li>Account: your name, e-mail address and password. Sign-in is handled by our authentication provider; we do not see your password.</li>
          <li>Profile and delivery: phone number and saved addresses.</li>
          <li>Orders: items, amounts, delivery details and payment status.</li>
          <li>Contact and custom stitching enquiries: your contact details, your message, the details of the outfit you describe and any reference photo you upload.</li>
          <li>Reviews: your rating and comment. Approved reviews are shown publicly with your first name.</li>
        </Points>
      </Section>

      <Section title="Information collected automatically">
        <Points>
          <li>Cookies needed to keep you signed in.</li>
          <li>Your shopping bag and a checkout reference are stored in your own browser.</li>
          <li>Your network address is used briefly to limit repeated form submissions. Our hosting provider may also keep server logs.</li>
        </Points>
        <p>The website does not currently include advertising or analytics trackers.</p>
      </Section>

      <Section title="How it is used">
        <p>
          To run your account, prepare and deliver orders, answer enquiries, send messages about your orders
          and requests, prevent misuse and meet our legal obligations.
        </p>
      </Section>

      <Section title="Who processes it for us">
        <Points>
          <li>Supabase: database, sign-in and file storage.</li>
          <li>Razorpay: payments. Card, UPI and bank details are entered with Razorpay and are not stored by this website.</li>
          <li>An e-mail delivery provider (Resend), when order and enquiry e-mails are switched on.</li>
          <li>Hosting: <Confirm>hosting provider and the countries where data is stored</Confirm>.</li>
          <li>Courier or delivery partners: <Confirm>names of delivery partners</Confirm>.</li>
        </Points>
        <p>If you message us on WhatsApp or Instagram, those services handle that conversation under their own policies.</p>
      </Section>

      <Section title="Reference photos">
        <p>
          Reference photos are kept in private storage and are not published. Please upload only images you are
          allowed to share, and avoid images that identify other people.
        </p>
      </Section>

      <Section title="Keeping and removing information">
        <p>
          Retention periods: <Confirm>how long accounts, orders, enquiries and reference photos are kept</Confirm>.
        </p>
        <p>
          To see, correct or delete your information, contact us. Some records, such as those of orders and
          payments, may have to be kept where the law requires it.
        </p>
        <p>
          Further rights and complaints: <Confirm>name and contact of the grievance officer or privacy contact, and response time, after legal review</Confirm>.
        </p>
      </Section>
    </PolicyPage>
  );
}
