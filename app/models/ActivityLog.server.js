import mongoose from "mongoose";

const { Schema } = mongoose;

const activityLogSchema = new Schema(
  {
    shopId: {
      type: Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
      index: true,
    },
    shopDomain: { type: String, required: true, index: true },
    campaignId: { type: Schema.Types.ObjectId, index: true },
    campaignType: { type: String, index: true },
    participantId: {
      type: Schema.Types.ObjectId,
      ref: "Participant",
      index: true,
    },
    type: { type: String, required: true, index: true },
    message: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true },
);

export default mongoose.models.ActivityLog ||
  mongoose.model("ActivityLog", activityLogSchema);
