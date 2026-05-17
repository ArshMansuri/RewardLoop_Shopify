import { useEffect, useMemo, useState } from "react";
import { useAppBridge } from "@shopify/app-bridge-react";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import ReferralDiscountCampaign from "../models/ReferralDiscountCampaign.server";
import Reward from "../models/Reward.server";
import RewardCompetition from "../models/RewardCompetition.server";
import { getCurrentShop } from "../utils/getCurrentShop.server";
import { rewardValueLabel } from "../utils/currency";
import rewardsStyles from "../styles/rewards.css?url";

export const links = () => [{ rel: "stylesheet", href: rewardsStyles }];

const statusLabels = {
  pending: "Pending",
  generated: "Generated",
  sent: "Sent",
  claimed: "Claimed",
  used: "Used",
  expired: "Expired",
  blocked: "Blocked",
};

const campaignTypeLabels = {
  referral_discount: "Referral offer",
  referral: "Referral offer",
  reward_competition: "Competition",
  competition: "Competition",
};

const formatDate = (dateValue) => {
  if (!dateValue) return "Not set";

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(dateValue));
};

const rewardLabel = (reward, currencyCode) => {
  if (reward.rewardDescription) return reward.rewardDescription;
  if (!reward.rewardType) return "Reward not set";
  return rewardValueLabel(
    reward.rewardType,
    reward.rewardValue,
    reward.rewardCurrencyCode || currencyCode,
  );
};

const serializeReward = (reward, campaignNames, currencyCode) => {
  const campaignId = reward.campaignId?.toString();
  const status = reward.used ? "used" : reward.status || "pending";

  return {
    id: reward._id.toString(),
    customer: reward.email || reward.customerId || "Customer",
    email: reward.email || "No email",
    campaignId,
    campaignName: campaignNames[campaignId] || "Unknown campaign",
    campaignType: reward.campaignType || "referral",
    campaignTypeLabel:
      campaignTypeLabels[reward.campaignType] || "Referral offer",
    rewardFor: reward.rewardFor || "Customer",
    rewardType: reward.rewardType || "custom",
    rewardValue: rewardLabel(reward, currencyCode),
    discountCode: reward.discountCode || "Not generated",
    shopifyDiscountId: reward.shopifyDiscountId || "",
    status,
    statusLabel: statusLabels[status] || "Pending",
    used: Boolean(reward.used),
    usedOrderId: reward.usedOrderId || "",
    createdAt: reward.createdAt?.toISOString(),
    expiresAt: reward.expiresAt?.toISOString(),
  };
};

export const loader = async ({ request }) => {
  try {
    const shop = await getCurrentShop(request);
    const currencyCode = shop.currencyCode || shop.currency || "USD";
    const rewards = await Reward.find({ shopDomain: shop.shopDomain })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const campaignIds = [
      ...new Set(
        rewards.map((reward) => reward.campaignId?.toString()).filter(Boolean),
      ),
    ];

    const [referralOffers, competitions] = await Promise.all([
      ReferralDiscountCampaign.find({
        _id: { $in: campaignIds },
        shopDomain: shop.shopDomain,
      })
        .select("name")
        .lean(),
      RewardCompetition.find({
        _id: { $in: campaignIds },
        shopDomain: shop.shopDomain,
      })
        .select("name")
        .lean(),
    ]);

    const campaignNames = {};
    for (const campaign of [...referralOffers, ...competitions]) {
      campaignNames[campaign._id.toString()] = campaign.name;
    }

    return {
      rewards: rewards.map((reward) =>
        serializeReward(reward, campaignNames, currencyCode),
      ),
      loadError: "",
    };
  } catch {
    return {
      rewards: [],
      loadError: "Rewards could not load. Try again.",
    };
  }
};

export default function Rewards() {
  const { rewards, loadError } = useLoaderData();
  const shopify = useAppBridge();
  const [searchValue, setSearchValue] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [selectedRewardId, setSelectedRewardId] = useState(
    rewards[0]?.id || "",
  );

  useEffect(() => {
    if (loadError) {
      shopify.toast.show(loadError, { isError: true });
    }
  }, [loadError, shopify]);

  const filteredRewards = useMemo(
    () =>
      rewards.filter((reward) => {
        const searchText =
          `${reward.customer} ${reward.email} ${reward.campaignName} ${reward.discountCode}`.toLowerCase();
        const matchesSearch = searchText.includes(
          searchValue.trim().toLowerCase(),
        );
        const matchesStatus =
          statusFilter === "all" || reward.status === statusFilter;
        const matchesType =
          typeFilter === "all" ||
          (typeFilter === "referral" &&
            !String(reward.campaignType).includes("competition")) ||
          (typeFilter === "competition" &&
            String(reward.campaignType).includes("competition"));

        return matchesSearch && matchesStatus && matchesType;
      }),
    [rewards, searchValue, statusFilter, typeFilter],
  );

  const selectedReward =
    rewards.find((reward) => reward.id === selectedRewardId) ||
    filteredRewards[0] ||
    rewards[0];

  const stats = useMemo(
    () => ({
      total: rewards.length,
      ready: rewards.filter((reward) =>
        ["generated", "sent"].includes(reward.status),
      ).length,
      claimed: rewards.filter((reward) => reward.status === "claimed").length,
      used: rewards.filter((reward) => reward.used).length,
    }),
    [rewards],
  );

  const showUnavailableAction = (message) => {
    shopify.toast.show(message, { isError: true });
  };

  return (
    <s-page heading="Rewards">
      <s-section>
        <div className="rewardloop-rewards-hero">
          <div>
            <s-text type="strong">Rewards generated by RewardLoop</s-text>
            <p>
              Track rewards, discount codes, usage, and expiry dates from
              referral offers and competitions.
            </p>
          </div>
          <div className="rewardloop-rewards-hero-note">
            <span>Latest 100 rewards</span>
          </div>
        </div>
      </s-section>

      <s-section>
        <div className="rewardloop-rewards-kpi-grid">
          <div className="rewardloop-rewards-kpi">
            <span>Total rewards</span>
            <strong>{stats.total}</strong>
            <small>All rewards created by your campaigns.</small>
          </div>
          <div className="rewardloop-rewards-kpi">
            <span>Ready to send</span>
            <strong>{stats.ready}</strong>
            <small>Rewards generated or sent to customers.</small>
          </div>
          <div className="rewardloop-rewards-kpi">
            <span>Claimed</span>
            <strong>{stats.claimed}</strong>
            <small>Customers who claimed their reward.</small>
          </div>
          <div className="rewardloop-rewards-kpi">
            <span>Used</span>
            <strong>{stats.used}</strong>
            <small>Rewards used on Shopify orders.</small>
          </div>
        </div>
      </s-section>

      <s-section>
        <div className="rewardloop-rewards-layout">
          <div className="rewardloop-rewards-card">
            <div className="rewardloop-rewards-header">
              <div>
                <s-text type="strong">Reward list</s-text>
                <p>Search by customer, campaign, or discount code.</p>
              </div>
              <span>{filteredRewards.length} shown</span>
            </div>

            <div className="rewardloop-rewards-toolbar">
              <label className="rewardloop-rewards-field">
                <span>Search rewards</span>
                <input
                  onChange={(event) => setSearchValue(event.target.value)}
                  placeholder="Search by customer, campaign, or code"
                  value={searchValue}
                />
              </label>
              <label className="rewardloop-rewards-field">
                <span>Status</span>
                <select
                  onChange={(event) => setStatusFilter(event.target.value)}
                  value={statusFilter}
                >
                  <option value="all">All statuses</option>
                  <option value="pending">Pending</option>
                  <option value="generated">Generated</option>
                  <option value="sent">Sent</option>
                  <option value="claimed">Claimed</option>
                  <option value="used">Used</option>
                  <option value="expired">Expired</option>
                  <option value="blocked">Blocked</option>
                </select>
              </label>
              <label className="rewardloop-rewards-field">
                <span>Campaign type</span>
                <select
                  onChange={(event) => setTypeFilter(event.target.value)}
                  value={typeFilter}
                >
                  <option value="all">All types</option>
                  <option value="referral">Referral offers</option>
                  <option value="competition">Competitions</option>
                </select>
              </label>
            </div>

            {filteredRewards.length > 0 ? (
              <div className="rewardloop-rewards-table-wrap">
                <table className="rewardloop-rewards-table">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Campaign</th>
                      <th>Reward type</th>
                      <th>Reward value</th>
                      <th>Discount code</th>
                      <th>Status</th>
                      <th>Used</th>
                      <th>Created</th>
                      <th>Expires</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRewards.map((reward) => (
                      <tr
                        className={
                          selectedReward?.id === reward.id
                            ? "rewardloop-rewards-selected-row"
                            : ""
                        }
                        key={reward.id}
                      >
                        <td>
                          <div className="rewardloop-reward-customer">
                            <strong>{reward.customer}</strong>
                            <small>{reward.email}</small>
                          </div>
                        </td>
                        <td>{reward.campaignName}</td>
                        <td>{reward.campaignTypeLabel}</td>
                        <td>{reward.rewardValue}</td>
                        <td>{reward.discountCode}</td>
                        <td>
                          <span
                            className={`rewardloop-rewards-status rewardloop-rewards-status-${reward.status}`}
                          >
                            {reward.statusLabel}
                          </span>
                        </td>
                        <td>{reward.used ? "Yes" : "No"}</td>
                        <td>{formatDate(reward.createdAt)}</td>
                        <td>{formatDate(reward.expiresAt)}</td>
                        <td>
                          <div className="rewardloop-rewards-actions">
                            <button
                              className="rewardloop-rewards-button"
                              onClick={() => setSelectedRewardId(reward.id)}
                              type="button"
                            >
                              View
                            </button>
                            <button
                              className="rewardloop-rewards-button"
                              onClick={() =>
                                showUnavailableAction(
                                  "Reward delivery actions will be connected when discount generation is built.",
                                )
                              }
                              type="button"
                            >
                              Send
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rewardloop-rewards-empty-state">
                <strong>No rewards found</strong>
                <p>
                  Rewards will appear here after customers unlock rewards from
                  referral offers or competitions.
                </p>
              </div>
            )}
          </div>

          <aside className="rewardloop-rewards-side">
            <div className="rewardloop-rewards-side-card">
              {selectedReward ? (
                <>
                  <div className="rewardloop-rewards-profile">
                    <span>{selectedReward.customer.slice(0, 1)}</span>
                    <div>
                      <s-text type="strong">{selectedReward.customer}</s-text>
                      <p>{selectedReward.email}</p>
                    </div>
                  </div>

                  <dl className="rewardloop-rewards-summary-list">
                    <div>
                      <dt>Campaign</dt>
                      <dd>{selectedReward.campaignName}</dd>
                    </div>
                    <div>
                      <dt>Campaign type</dt>
                      <dd>{selectedReward.campaignTypeLabel}</dd>
                    </div>
                    <div>
                      <dt>Reward for</dt>
                      <dd>{selectedReward.rewardFor}</dd>
                    </div>
                    <div>
                      <dt>Reward value</dt>
                      <dd>{selectedReward.rewardValue}</dd>
                    </div>
                    <div>
                      <dt>Discount code</dt>
                      <dd>{selectedReward.discountCode}</dd>
                    </div>
                    <div>
                      <dt>Status</dt>
                      <dd>{selectedReward.statusLabel}</dd>
                    </div>
                    <div>
                      <dt>Used order</dt>
                      <dd>{selectedReward.usedOrderId || "Not used"}</dd>
                    </div>
                    <div>
                      <dt>Expires</dt>
                      <dd>{formatDate(selectedReward.expiresAt)}</dd>
                    </div>
                  </dl>

                  <div className="rewardloop-rewards-side-actions">
                    <button
                      className="rewardloop-rewards-button rewardloop-rewards-button-primary"
                      onClick={() =>
                        showUnavailableAction(
                          "Sending rewards will be connected when email and discount delivery are built.",
                        )
                      }
                      type="button"
                    >
                      Send reward
                    </button>
                    <button
                      className="rewardloop-rewards-button"
                      onClick={() =>
                        showUnavailableAction(
                          "Blocking rewards will be connected with abuse review.",
                        )
                      }
                      type="button"
                    >
                      Block reward
                    </button>
                  </div>
                </>
              ) : (
                <div className="rewardloop-rewards-empty-side">
                  <s-text type="strong">No reward selected</s-text>
                  <p>Select a reward to view its code, status, and usage.</p>
                </div>
              )}
            </div>

            <div className="rewardloop-rewards-side-card">
              <s-text type="strong">Reward status guide</s-text>
              <div className="rewardloop-rewards-tip-list">
                <div>
                  <span>1</span>
                  <p>
                    Pending means the customer earned a reward but no code
                    exists yet.
                  </p>
                </div>
                <div>
                  <span>2</span>
                  <p>Generated means the discount code is ready to send.</p>
                </div>
                <div>
                  <span>3</span>
                  <p>
                    Used means Shopify has recorded the discount on an order.
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </s-section>
    </s-page>
  );
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
