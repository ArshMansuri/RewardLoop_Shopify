import mongoose from "mongoose";

const { Schema } = mongoose;

const usageLimitSchema = new Schema(
  {
    shopId: {
      type: Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
      index: true,
    },
    shopDomain: { type: String, required: true, index: true },
    plan: { type: String },
    month: { type: String, required: true, index: true },
    limits: { type: Schema.Types.Mixed },
    used: { type: Schema.Types.Mixed },
    resetAt: { type: Date },
  },
  { timestamps: true },
);

usageLimitSchema.index({ shopDomain: 1, month: 1 }, { unique: true });

export default mongoose.models.UsageLimit ||
  mongoose.model("UsageLimit", usageLimitSchema);
