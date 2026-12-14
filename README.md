# Card Entry

Card-entry page with a Vercel serverless endpoint that creates and confirms Stripe
PaymentIntents. Stripe.js creates a PaymentMethod from Stripe Elements in the
browser; the server receives its ID and never handles raw card details.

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