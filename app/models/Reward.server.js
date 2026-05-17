import mongoose from "mongoose";

const { Schema } = mongoose;

const rewardSchema = new Schema(
  {
    shopId: {
      type: Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
      index: true,
    },
    shopDomain: { type: String, required: true, index: true },
    campaignId: { type: Schema.Types.ObjectId, required: true, index: true },
    campaignType: { type: String, required: true, index: true },
    participantId: {
      type: Schema.Types.ObjectId,
      ref: "Participant",
      index: true,
    },
    customerId: { type: String, index: true },
    email: { type: String, index: true },
    rewardFor: { type: String },
    rewardType: { type: String },
    rewardValue: { type: Number },
    rewardCurrencyCode: { type: String },
    rewardDescription: { type: String },
    discountCode: { type: String, index: true },
    shopifyDiscountId: { type: String },
    status: { type: String, default: "pending", index: true },
    used: { type: Boolean, default: false },
    usedOrderId: { type: String },
    expiresAt: { type: Date },
  },
  { timestamps: true },
);

export default mongoose.models.Reward || mongoose.model("Reward", rewardSchema);
