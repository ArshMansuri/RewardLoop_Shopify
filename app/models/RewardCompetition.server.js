import mongoose from "mongoose";

const { Schema } = mongoose;

const rewardCompetitionSchema = new Schema(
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
    competitionType: { type: String },
    entryTriggerType: { type: String },
    entryRules: { type: Schema.Types.Mixed },
    reward: { type: Schema.Types.Mixed },
    leaderboard: { type: Schema.Types.Mixed },
    winnerSettings: { type: Schema.Types.Mixed },
    widgetDesign: { type: Schema.Types.Mixed },
  },
  { timestamps: true },
);

export default mongoose.models.RewardCompetition ||
  mongoose.model("RewardCompetition", rewardCompetitionSchema);
