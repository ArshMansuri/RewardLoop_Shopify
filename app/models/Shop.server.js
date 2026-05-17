import mongoose from "mongoose";

const { Schema } = mongoose;

const shopSchema = new Schema(
  {
    shopDomain: { type: String, required: true, unique: true, index: true },
    accessToken: { type: String },
    email: { type: String },
    currency: { type: String },
    currencyCode: { type: String, default: "USD" },
    currencySymbol: { type: String, default: "$" },
    moneyFormat: { type: String, default: "${{amount}}" },
    timezone: { type: String },
    plan: { type: String },
    billingStatus: { type: String },
    appStatus: { type: String, default: "installed" },
    appEmbedEnabled: { type: Boolean, default: false },
    setupGuide: {
      subscriptionStarted: { type: Boolean, default: false },
      themeAppEmbedEnabled: { type: Boolean, default: false },
      referralOfferCreated: { type: Boolean, default: false },
      collapsed: { type: Boolean, default: false },
    },
  },
  { timestamps: true },
);

export default mongoose.models.Shop || mongoose.model("Shop", shopSchema);
