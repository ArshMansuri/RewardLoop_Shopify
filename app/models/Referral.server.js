import mongoose from "mongoose";

const { Schema } = mongoose;

const referralSchema = new Schema(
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
      required: true,
      index: true,
    },
    referralCode: { type: String, index: true },
    friend: { type: Schema.Types.Mixed },
    subscribed: { type: Boolean, default: false },
    purchased: { type: Boolean, default: false },
    orderId: { type: String, index: true },
    counted: { type: Boolean, default: false },
    blockedReason: { type: String },
    suspicious: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export default mongoose.models.Referral ||
  mongoose.model("Referral", referralSchema);
