import { getCurrentShop } from "../utils/getCurrentShop.server";

export const loader = async ({ request }) => {
  const shop = await getCurrentShop(request);

  return Response.json({
    currencyCode: shop.currencyCode || shop.currency || "USD",
    currencySymbol: shop.currencySymbol || "$",
    moneyFormat: shop.moneyFormat || "${{amount}}",
  });
};
