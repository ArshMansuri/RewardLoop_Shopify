import mongoose from "mongoose";

const { Schema } = mongoose;

const referralDiscountCampaignSchema = new Schema(
  {
    shopId: {
      type: Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
      index: true,
    },
    shopDomain: { type: String, required: true, index: true },
    name: { type: String, required: true },
    status: { type: String, default: "draft", index: true },
    startDate: { type: Date },
    endDate: { type: Date },
    displayPages: [{ type: String }],
    discountType: { type: String },
    triggerType: { type: String },
    referrerReward: { type: Schema.Types.Mixed },
    friendReward: { type: Schema.Types.Mixed },
    repeatRules: { type: Schema.Types.Mixed },
    abuseProtection: { type: Schema.Types.Mixed },
    widgetDesign: { type: Schema.Types.Mixed },
  },
  { timestamps: true },
);

export default mongoose.models.ReferralDiscountCampaign ||
  mongoose.model("ReferralDiscountCampaign", referralDiscountCampaignSchema);
