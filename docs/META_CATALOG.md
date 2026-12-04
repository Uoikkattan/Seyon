# SEYON — Meta (Instagram) product catalogue

Intended Instagram account: **@seyon.threadline.designs** (<https://www.instagram.com/seyon.threadline.designs/>), already the website's default Instagram link. A value saved in Admin → Settings overrides it.

Nothing in this repository signs in to Instagram or Meta or changes anything there. The website only publishes a feed for Meta to fetch.

## 1. The feed

Address: `<site address>/feeds/meta-catalog.csv` (public, read only; it holds nothing that is not already on the product pages).

| Column | Source |
|---|---|
| `id` | product's database id (keep products rather than re-creating them) |
| `title`, `description` | name; description, or the short description. Markup and links are removed |
| `availability` | `out of stock` when marked so or quantity is 0; otherwise `in stock` (includes made to order) |
| `condition` | `new` |
| `price`, `sale_price` | INR; with a higher original price, that is `price` and the selling price is `sale_price` |
| `link` | product page, built from `NEXT_PUBLIC_SITE_URL` |
| `image_link`, `additional_image_link` | JPEG or PNG product photos, in admin order (up to 11) |
| `brand`, `product_type` | SEYON THREADLINE DESIGNS; category name |

A product is listed only if it is published and has a price above zero, a description, a category and a JPEG or PNG photo. Not listed: sample designs, "By consultation" products, WebP or AVIF-only products. Response headers `X-Feed-Items` and `X-Feed-Excluded` give the counts.

If the site address or database is not configured, or the read fails, the feed answers **503**, never an empty file.

### Limits

- Sizes and colours are not sent as separate variants. `google_product_category`, `gender`, `age_group`, `size` and `color` are not sent. Meta's field reference says clothing shops may need more fields; check the warnings after the first upload.
- Image size is not checked. Upload photos of at least 500 × 500 pixels and under 8 MB.
- India may need further fields (such as country of origin and manufacturer details). Confirm in Commerce Manager.

Field names and values: <https://developers.facebook.com/docs/commerce-platform/catalog/fields> (read on 4 December 2026).

## 2. Before connecting (website side)

- [ ] Site deployed on a public HTTPS domain you own, with `NEXT_PUBLIC_SITE_URL` set to it.
- [ ] Database migrations applied; real products published with prices and JPEG/PNG photographs.
- [ ] Contact details published and the policy pages approved.
- [ ] Customers able to buy. **Live Razorpay keys are currently rejected by the code**, so the site cannot take real payments yet.

## 3. Manual steps in Meta (owner only)

Meta's help pages for these steps could not be read automatically, so menu names and eligibility rules below are **not verified**. Follow what Meta shows.

1. In the Instagram app, make sure @seyon.threadline.designs is a **Business** (professional) account.
2. Create, or choose, the SEYON **Facebook Page** and connect the Instagram account to it.
3. In **Meta Business Suite** settings (business portfolio), add the Page and the Instagram account, and keep two-factor authentication on.
4. In business settings → **Brand safety → Domains**, add your domain and verify it. The DNS TXT method needs no website change.
5. In **Commerce Manager**, create a **catalogue** for products, owned by the same business portfolio.
6. In the catalogue, **Data sources → Add items → Data feed**, choose a scheduled feed, enter the feed address, set a daily (or hourly) fetch and INR.
7. After the first fetch, compare the item count with your published products and clear the reported errors.
8. Set up a **shop** if offered, with checkout on your website, assign the catalogue and the Instagram account, and submit for review.
9. After approval, enable product tagging in the Instagram app. Check Meta's current availability for India; it was not confirmed here.

Never share Meta or Instagram passwords or access tokens in chat or commit them.

## 4. What was tested

Unit tests for the mapping; a production build against a fake product API on the same computer (CSV served; failed read gives 503); against the empty staging database the feed answers 503. **Not tested:** real products, a public address, or any fetch by Meta.
