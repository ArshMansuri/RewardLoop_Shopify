import { connectMongo } from "../db.server";
import Shop from "../models/Shop.server";
import { authenticate } from "../shopify.server";
import { getCurrencySymbol } from "./currency.server";

const shopInfoQuery = `#graphql
  query ShopInfo {
    shop {
      name
      myshopifyDomain
      currencyCode
      currencyFormats {
        moneyFormat
      }
    }
  }
`;

export async function getCurrentShop(request) {
  const { admin, session } = await authenticate.admin(request);

  if (!session?.shop) {
    throw new Error("Authenticated Shopify session is missing a shop domain.");
  }

  await connectMongo();

  let shopCurrency = {};
  try {
    const response = await admin.graphql(shopInfoQuery);
    const shopInfo = (await response.json())?.data?.shop;
    const currencyCode = shopInfo?.currencyCode || "USD";

    shopCurrency = {
      currency: currencyCode,
      currencyCode,
      currencySymbol: getCurrencySymbol(currencyCode),
      moneyFormat: shopInfo?.currencyFormats?.moneyFormat || "${{amount}}",
    };
  } catch {
    shopCurrency = {};
  }

  const update = {
    $setOnInsert: {
      shopDomain: session.shop,
      appStatus: "installed",
      appEmbedEnabled: false,
      currencyCode: "USD",
      currencySymbol: "$",
      moneyFormat: "${{amount}}",
    },
  };

  if (Object.keys(shopCurrency).length > 0) {
    update.$set = { ...shopCurrency };
  }

  if (session.accessToken) {
    update.$set ||= {};
    update.$set.accessToken = session.accessToken;
  }

  return Shop.findOneAndUpdate({ shopDomain: session.shop }, update, {
    new: true,
    upsert: true,
  });
}
