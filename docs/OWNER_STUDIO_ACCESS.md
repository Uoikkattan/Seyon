# Owner Product Studio access

Owner access is intentionally **disabled by default**. The `/owner/products`
route and every Owner Studio mutation fail closed unless the server receives a
valid allowlist of exactly two distinct e-mail addresses.

## Activate later

When the SEYON project is complete:

1. Confirm both people already have the existing `admin` role in
   `public.profiles`. Do not create a public owner registration flow.
2. Set this server-only deployment secret in the local/deployment secret
   manager, without using the `NEXT_PUBLIC_` prefix:

   ```env
   SEYON_OWNER_EMAILS=first-approved@example.com,second-approved@example.com
   ```

3. Restart/redeploy the application so the server reads the secret.

The authorization code requires exactly two comma-separated, unique, valid
email addresses. It compares the verified Supabase user's email on the server
and also requires the existing database-backed `admin` role. Customers,
students, recruiters, and other admins are denied access to the Owner Studio.

Until `SEYON_OWNER_EMAILS` is configured with exactly two addresses, no account
can enter `/owner/products`, including the current admin account.

No production database, Supabase policy, environment file, deployment, or
GitHub repository should be changed to keep access disabled now.
