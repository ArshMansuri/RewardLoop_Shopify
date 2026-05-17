import { useMemo, useState } from "react";
import { useLoaderData, useNavigate } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import ReferralDiscountCampaign from "../models/ReferralDiscountCampaign.server";
import { getCurrentShop } from "../utils/getCurrentShop.server";
import { rewardValueLabel } from "../utils/currency";
import referralDiscountsStyles from "../styles/referral-discounts.css?url";

const statusLabels = {
  active: "Active",
  draft: "Draft",
  paused: "Paused",
};

const rewardLabel = (reward, fallbackCurrencyCode = "USD") => {
  if (!reward?.enabled && reward?.enabled !== undefined) return "No reward";
  if (!reward?.type) return "Not set";
  return rewardValueLabel(
    reward.type,
    reward.value,
    reward.rewardCurrencyCode || fallbackCurrencyCode,
  );
};

const defaultWidgetDesign = {
  title: "Give 10%, Get 15%",
  description:
    "Share your link with a friend. When they subscribe, they get a reward and you get a reward.",
  buttonText: "Join & Get Link",
  successMessage: "Your referral link is ready.",
  backgroundColor: "#ffffff",
  textColor: "#111827",
  buttonColor: "#2563eb",
  borderRadius: 8,
  position: "inline",
};

const formatDate = (dateValue) => {
  if (!dateValue) return "Not set";

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(dateValue));
};

const serializeCampaign = (campaign, currencyCode) => ({
  id: campaign._id.toString(),
  name: campaign.name,
  status: campaign.status || "draft",
  displayPages: campaign.displayPages || [],
  discountType: campaign.discountType || "both_people",
  customerReward: rewardLabel(campaign.referrerReward, currencyCode),
  friendReward: rewardLabel(campaign.friendReward, currencyCode),
  widgetDesign: {
    ...defaultWidgetDesign,
    ...(campaign.widgetDesign || {}),
  },
  participants: 0,
  rewards: 0,
  updatedAt: campaign.updatedAt?.toISOString(),
  createdAt: campaign.createdAt?.toISOString(),
});

export const loader = async ({ request }) => {
  const shop = await getCurrentShop(request);
  const campaigns = await ReferralDiscountCampaign.find({
    shopDomain: shop.shopDomain,
  })
    .sort({ updatedAt: -1 })
    .lean();

  return {
    campaigns: campaigns.map((campaign) =>
      serializeCampaign(campaign, shop.currencyCode || shop.currency || "USD"),
    ),
  };
};

export const links = () => [
  { rel: "stylesheet", href: referralDiscountsStyles },
];

const emptyInsights = [
  "Create one clear offer first, then test it on product pages.",
  "Start with a draft until the copy and reward amount are ready.",
  "Use both customer and friend rewards when you want faster growth.",
];

export default function ReferralDiscounts() {
  const { campaigns } = useLoaderData();
  const navigate = useNavigate();
  const [searchValue, setSearchValue] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [rewardFilter, setRewardFilter] = useState("all");
  const [previewCampaignId, setPreviewCampaignId] = useState(
    campaigns[0]?.id || "",
  );

  const stats = useMemo(() => {
    const activeCount = campaigns.filter(
      (campaign) => campaign.status === "active",
    ).length;
    const draftCount = campaigns.filter(
      (campaign) => campaign.status === "draft",
    ).length;
    const totalParticipants = campaigns.reduce(
      (sum, campaign) => sum + campaign.participants,
      0,
    );
    const totalRewards = campaigns.reduce(
      (sum, campaign) => sum + campaign.rewards,
      0,
    );

    return {
      total: campaigns.length,
      activeCount,
      draftCount,
      totalParticipants,
      totalRewards,
    };
  }, [campaigns]);

  const filteredCampaigns = useMemo(() => {
    return campaigns.filter((campaign) => {
      const matchesSearch = campaign.name
        .toLowerCase()
        .includes(searchValue.trim().toLowerCase());
      const matchesStatus =
        statusFilter === "all" || campaign.status === statusFilter;
      const matchesReward =
        rewardFilter === "all" || campaign.discountType === rewardFilter;

      return matchesSearch && matchesStatus && matchesReward;
    });
  }, [campaigns, rewardFilter, searchValue, statusFilter]);

  const openCreateOffer = () => {
    navigate("/app/referral-discounts/new");
  };

  const previewCampaign =
    campaigns.find((campaign) => campaign.id === previewCampaignId) ||
    campaigns[0];

  return (
    <s-page heading="Referral offers">
      <s-section>
        <div className="rewardloop-list-hero">
          <div>
            <s-text type="strong">Grow sales with customer referrals</s-text>
            <p>
              Create offers that reward customers for sharing your store with
              friends. Keep offers in draft while you review them, then make
              them active when they are ready.
            </p>
          </div>
          <div className="rewardloop-hero-actions">
            <s-button onClick={openCreateOffer} variant="primary">
              Create offer
            </s-button>
          </div>
        </div>
      </s-section>

      <s-section>
        <div className="rewardloop-metric-grid">
          <div className="rewardloop-list-metric">
            <span>Total offers</span>
            <strong>{stats.total}</strong>
            <small>All referral offers in this store</small>
          </div>
          <div className="rewardloop-list-metric">
            <span>Active</span>
            <strong>{stats.activeCount}</strong>
            <small>Visible to customers</small>
          </div>
          <div className="rewardloop-list-metric">
            <span>Drafts</span>
            <strong>{stats.draftCount}</strong>
            <small>Saved but not live</small>
          </div>
          <div className="rewardloop-list-metric">
            <span>Rewards earned</span>
            <strong>{stats.totalRewards}</strong>
            <small>From referral activity</small>
          </div>
        </div>
      </s-section>

      <s-section>
        <div className="rewardloop-list-layout">
          <div className="rewardloop-list-main-card">
            <div className="rewardloop-list-header">
              <div>
                <s-text type="strong">Your referral offers</s-text>
                <p>
                  Review offer status, rewards, and where each widget appears.
                </p>
              </div>
              <span>{filteredCampaigns.length} shown</span>
            </div>

            <div className="rewardloop-list-toolbar">
              <label className="rewardloop-field">
                <span>Search offers</span>
                <input
                  onChange={(event) => setSearchValue(event.target.value)}
                  placeholder="Search by offer name"
                  value={searchValue}
                />
              </label>
              <label className="rewardloop-field">
                <span>Status</span>
                <select
                  onChange={(event) => setStatusFilter(event.target.value)}
                  value={statusFilter}
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="draft">Draft</option>
                  <option value="paused">Paused</option>
                </select>
              </label>
              <label className="rewardloop-field">
                <span>Reward setup</span>
                <select
                  onChange={(event) => setRewardFilter(event.target.value)}
                  value={rewardFilter}
                >
                  <option value="all">All setups</option>
                  <option value="referrer_only">Customer only</option>
                  <option value="both_people">Customer and friend</option>
                </select>
              </label>
            </div>

            {filteredCampaigns.length > 0 ? (
              <div className="rewardloop-table-wrap">
                <table className="rewardloop-table rewardloop-offer-table">
                  <thead>
                    <tr>
                      <th>Offer</th>
                      <th>Status</th>
                      <th>Customer reward</th>
                      <th>Friend reward</th>
                      <th>Customers</th>
                      <th>Rewards</th>
                      <th>Updated</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCampaigns.map((campaign) => (
                      <tr
                        className={
                          previewCampaign?.id === campaign.id
                            ? "rewardloop-selected-row"
                            : ""
                        }
                        key={campaign.id}
                      >
                        <td>
                          <div className="rewardloop-offer-name">
                            <strong>{campaign.name}</strong>
                            <small>
                              {campaign.discountType === "both_people"
                                ? "Customer and friend rewards"
                                : "Customer reward only"}
                            </small>
                          </div>
                        </td>
                        <td>
                          <span
                            className={`rewardloop-status rewardloop-status-${campaign.status}`}
                          >
                            {statusLabels[campaign.status] || "Draft"}
                          </span>
                        </td>
                        <td>{campaign.customerReward}</td>
                        <td>{campaign.friendReward}</td>
                        <td>{campaign.participants}</td>
                        <td>{campaign.rewards}</td>
                        <td>{formatDate(campaign.updatedAt)}</td>
                        <td>
                          <div className="rewardloop-actions">
                            <s-button
                              onClick={() =>
                                navigate(
                                  `/app/referral-discounts/new?edit=${campaign.id}`,
                                )
                              }
                              variant="tertiary"
                            >
                              Edit
                            </s-button>
                            <s-button
                              onClick={() => setPreviewCampaignId(campaign.id)}
                              variant="tertiary"
                            >
                              Preview
                            </s-button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rewardloop-empty-state">
                <strong>No referral offers found</strong>
                <p>
                  Create your first offer or adjust the filters to see saved
                  offers.
                </p>
                <s-button onClick={openCreateOffer} variant="primary">
                  Create referral offer
                </s-button>
              </div>
            )}
          </div>

          <aside className="rewardloop-list-aside">
            <div className="rewardloop-side-card">
              <div className="rewardloop-preview-card">
                <s-text type="strong">Offer preview</s-text>
                {previewCampaign ? (
                  <>
                    <div
                      className={`rewardloop-widget-preview rewardloop-widget-preview-${previewCampaign.widgetDesign.position}`}
                      style={{
                        backgroundColor:
                          previewCampaign.widgetDesign.backgroundColor,
                        borderRadius: `${previewCampaign.widgetDesign.borderRadius}px`,
                        color: previewCampaign.widgetDesign.textColor,
                      }}
                    >
                      <strong>{previewCampaign.widgetDesign.title}</strong>
                      <p
                        style={{
                          color: previewCampaign.widgetDesign.textColor,
                        }}
                      >
                        {previewCampaign.widgetDesign.description}
                      </p>
                      <input placeholder="Enter your email" />
                      <button
                        style={{
                          backgroundColor:
                            previewCampaign.widgetDesign.buttonColor,
                          borderRadius: `${Math.max(
                            Number(previewCampaign.widgetDesign.borderRadius) -
                              2,
                            0,
                          )}px`,
                        }}
                      >
                        {previewCampaign.widgetDesign.buttonText}
                      </button>
                      <small>
                        {previewCampaign.widgetDesign.successMessage}
                      </small>
                    </div>
                    <dl className="rewardloop-summary-list">
                      <div>
                        <dt>Offer</dt>
                        <dd>{previewCampaign.name}</dd>
                      </div>
                      <div>
                        <dt>Status</dt>
                        <dd>
                          {statusLabels[previewCampaign.status] || "Draft"}
                        </dd>
                      </div>
                      <div>
                        <dt>Customer</dt>
                        <dd>{previewCampaign.customerReward}</dd>
                      </div>
                      <div>
                        <dt>Friend</dt>
                        <dd>{previewCampaign.friendReward}</dd>
                      </div>
                    </dl>
                  </>
                ) : (
                  <div className="rewardloop-recommendation-list">
                    {emptyInsights.map((insight, index) => (
                      <div key={insight}>
                        <span>{index + 1}</span>
                        <p>{insight}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="rewardloop-side-card">
              <div className="rewardloop-preview-card">
                <s-text type="strong">Next to build</s-text>
                <dl className="rewardloop-summary-list">
                  <div>
                    <dt>Widget</dt>
                    <dd>Storefront form</dd>
                  </div>
                  <div>
                    <dt>Tracking</dt>
                    <dd>Email signups</dd>
                  </div>
                  <div>
                    <dt>Rewards</dt>
                    <dd>Discount codes</dd>
                  </div>
                </dl>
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
