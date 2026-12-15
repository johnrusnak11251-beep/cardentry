# Card Entry

Card-entry page with a Vercel serverless endpoint that creates and confirms Stripe
PaymentIntents using server-submitted card details. The CVC field is optional.

## Configure Vercel

1. Import this repository into Vercel; the project root should be the repository
   root.
2. Set `STRIPE_SECRET_KEY` in the Vercel project environment variables. Use the
   secret key for the same Stripe account and mode as the publishable key in
   `index.html`. Never put the secret key in browser code or commit it.
3. Deploy the project on Vercel. GitHub Pages cannot run `/api/charge`; the page
   and API must be served from the same Vercel origin.
4. For local development, set `STRIPE_SECRET_KEY` in your shell and run
   `npm install` followed by `npm run dev`.

The page accepts dollar amounts from $0.50 through $1,000.00. The API converts
the submitted dollar string to integer cents and independently enforces this
range. It only accepts same-origin JSON POST requests. Stripe.js handles
additional card authentication, such as 3D Secure, when Stripe returns
`requires_action`.

This deployment sends raw card numbers (and optional CVC) through the Vercel
function. Use this mode only with the required PCI DSS Level 1 compliance and
Stripe approval for raw card-data API access. Never log or persist card numbers
or CVC values.