import "dotenv/config";
import "@shopify/shopify-app-react-router/adapters/node";
import {
  ApiVersion,
  AppDistribution,
  shopifyApp,
} from "@shopify/shopify-app-react-router/server";
import { MongoDBSessionStorage } from "@shopify/shopify-app-session-storage-mongodb";

const mongoDbUri = process.env.MONGODB_URI;
const configuredAppUrl = process.env.SHOPIFY_APP_URL || process.env.HOST || "";
const appUrl =
  configuredAppUrl && !configuredAppUrl.startsWith("http")
    ? `https://${configuredAppUrl}`
    : configuredAppUrl;

if (!mongoDbUri) {
  throw new Error("MONGODB_URI is missing. Add it to your .env file.");
}

const mongoDbUrl = new URL(mongoDbUri);
const mongoDbName =
  mongoDbUrl.pathname.replace(/^\//, "") || "rewardloop_shopify";
mongoDbUrl.pathname = `/${mongoDbName}`;

const shopify = shopifyApp({
  apiKey: process.env.SHOPIFY_API_KEY,
  apiSecretKey: process.env.SHOPIFY_API_SECRET || "",
  apiVersion: ApiVersion.October25,
  scopes: process.env.SCOPES?.split(","),
  appUrl,
  authPathPrefix: "/auth",
  sessionStorage: new MongoDBSessionStorage(mongoDbUrl, mongoDbName),
  distribution: AppDistribution.AppStore,
  future: {
    expiringOfflineAccessTokens: true,
  },
  ...(process.env.SHOP_CUSTOM_DOMAIN
    ? { customShopDomains: [process.env.SHOP_CUSTOM_DOMAIN] }
    : {}),
});

export default shopify;
export const shopifyApiKey = process.env.SHOPIFY_API_KEY;
export const apiVersion = ApiVersion.October25;
export const addDocumentResponseHeaders = shopify.addDocumentResponseHeaders;
export const authenticate = shopify.authenticate;
export const unauthenticated = shopify.unauthenticated;
export const login = shopify.login;
export const registerWebhooks = shopify.registerWebhooks;
export const sessionStorage = shopify.sessionStorage;
