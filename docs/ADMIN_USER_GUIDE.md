# SEYON — Admin user guide

Sign in at `/login` with an administrator account, then open `/admin`. Other accounts are refused. Screens marked (12) need database migration 12; without it they show a "needs migration" notice.

## Overview (12)

Order counts by stage, revenue, customers, products, items waiting for attention and recent orders. **Revenue** counts captured payments on orders that are neither cancelled nor waiting for a refund. It is not an accounting report.

## Products

- Search by name or reference. **Add product** creates one.
- A product appears in the shop only when **published**. Use Publish / Unpublish in the list or the form.
- **Price** is what the customer pays. **Compare-at price** (12) is optional, must be higher than the price, and shows as the crossed-out "was" price. Only enter a genuine former price.
- Stock quantity and stock status control whether the item can be bought.
- Images (JPEG, PNG, WebP or AVIF, up to 5 MB): upload, **Make primary**, move earlier or later (12), **Remove**. Use your own product photographs.

## Categories

Create, edit, order and activate categories. Inactive categories are hidden from the shop.

## Orders

- Search (12) by order number, customer name, e-mail or phone; filter by order status and payment state.
- Open an order for customer details, items, status history (12) and an internal note that customers never see.
- Allowed status changes:

| From | To |
|---|---|
| Pending | Confirmed, Cancelled |
| Confirmed | In production, Ready, Shipped, Delivered, Cancelled |
| In production | Ready, Shipped, Delivered, Cancelled |
| Ready | Shipped, Delivered, Cancelled |
| Shipped | Delivered |
| Delivered, Cancelled | final |

- Cancelling returns reserved stock once. If the order was paid, it is flagged **Refund required**.

### Refunds (manual)

The site never moves money. Issue the refund in the Razorpay dashboard, then enter the refund id (`rfnd_…`) on the order and record **Refund initiated**, later **Refund completed**.

## Customers (12)

Search by name, e-mail or phone. A customer's page shows account state, orders and addresses. It is read-only.

## Reviews (12)

Tabs: pending, approved, rejected. **Approve** publishes a review on the product page; **Reject** keeps it hidden. You cannot edit a customer's words. "Verified purchase" is set automatically for delivered orders. Do not approve reviews you know are not genuine.

## Settings (12)

Store name, tagline, logo (up to 1 MB), contact e-mail and phone, WhatsApp number, address, social links, announcement bar, home-page promotion, and whether sample designs show while no product is published. **Everything here is public.** Leave a field empty rather than entering a placeholder. Links must be `https://` addresses or pages on this site.

## Custom stitching

Filter by status, open the customer's reference photo (12; the link expires after 10 minutes — reload the page for a new one), reply on WhatsApp when the contact is a phone number, set the status and keep an internal note.

## Contact enquiries

Filter by status, read the message, set new / replied / closed and keep an internal note.

## Good habits

- Give admin rights only to named people; remove them with `update public.profiles set role = 'customer' where id = '<user id>';`
- Sign out on shared computers.
- Customer details are personal data: do not copy them into other tools without a reason.
