import mongoose from "mongoose";

const { Schema } = mongoose;

const participantSchema = new Schema(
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
    customerId: { type: String, index: true },
    email: { type: String, index: true },
    name: { type: String },
    phone: { type: String },
    referralCode: { type: String, index: true },
    referralLink: { type: String },
    validReferrals: { type: Number, default: 0 },
    entries: { type: Number, default: 0 },
    rewardUnlocked: { type: Boolean, default: false },
    rewardGenerated: { type: Boolean, default: false },
    rewardClaimed: { type: Boolean, default: false },
    isWinner: { type: Boolean, default: false },
    riskLabel: { type: String },
    joinedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

participantSchema.index({ shopDomain: 1, campaignId: 1, referralCode: 1 });

export default mongoose.models.Participant ||
  mongoose.model("Participant", participantSchema);
