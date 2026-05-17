# RewardLoop Shopify App

RewardLoop is a Shopify React Router public app.

## Local Development

Install dependencies:

```shell
npm install
```

Configure environment variables in `.env`:

```shell
MONGODB_URI=mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/rewardloop_shopify?retryWrites=true&w=majority
SHOPIFY_API_KEY=
SHOPIFY_API_SECRET=
SCOPES=read_products,read_orders,write_discounts,read_customers,write_customers
SHOPIFY_APP_URL=
```

Start Shopify app development:

```shell
shopify app dev
```

## Storage

- Database: MongoDB Atlas.
- Shopify sessions: MongoDB session storage via `@shopify/shopify-app-session-storage-mongodb`.
- RewardLoop app data: MongoDB/Mongoose models in `app/models`.
- SQLite and Prisma are not required.

## UI

This app uses Shopify `s-*` web components and plain CSS. Do not use Polaris React components, Tailwind CSS, Bootstrap, or other CSS libraries.

## Useful Commands

```shell
npm run build
npm run lint
npm run typecheck
shopify app dev
```
