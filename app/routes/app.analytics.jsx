import { useEffect, useMemo, useState } from "react";
/* eslint-disable react/prop-types */
import { useAppBridge } from "@shopify/app-bridge-react";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import Participant from "../models/Participant.server";
import Referral from "../models/Referral.server";
import ReferralDiscountCampaign from "../models/ReferralDiscountCampaign.server";
import Reward from "../models/Reward.server";
import RewardCompetition from "../models/RewardCompetition.server";
import { getCurrentShop } from "../utils/getCurrentShop.server";
import { formatMoney } from "../utils/currency";
import analyticsStyles from "../styles/analytics.css?url";

export const links = () => [{ rel: "stylesheet", href: analyticsStyles }];

const campaignTypeLabel = (type) =>
  String(type || "").includes("competition") ? "Competition" : "Referral offer";

const formatDateKey = (date) => date.toISOString().slice(0, 10);

const formatShortDate = (dateKey) =>
  new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
  }).format(new Date(`${dateKey}T00:00:00`));

const buildDateSeries = (participants, referrals) => {
  const today = new Date();
  const series = Array.from({ length: 14 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (13 - index));
    return {
      date: formatDateKey(date),
      label: formatShortDate(formatDateKey(date)),
      participants: 0,
      subscribers: 0,
    };
  });
  const byDate = Object.fromEntries(series.map((item) => [item.date, item]));

  for (const participant of participants) {
    const date = formatDateKey(
      new Date(participant.joinedAt || participant.createdAt),
    );
    if (byDate[date]) byDate[date].participants += 1;
  }

  for (const referral of referrals) {
    if (!referral.subscribed) continue;
    const date = formatDateKey(new Date(referral.createdAt));
    if (byDate[date]) byDate[date].subscribers += 1;
  }

  return series;
};

const safeRate = (value, total) =>
  total > 0 ? Math.round((value / total) * 1000) / 10 : 0;

const linePoints = (series, key) => {
  const max = Math.max(...series.map((item) => item[key]), 1);
  const width = 520;
  const height = 160;
  const step = width / Math.max(series.length - 1, 1);

  return series
    .map((item, index) => {
      const x = Math.round(index * step);
      const y = Math.round(height - (item[key] / max) * 128 - 16);
      return `${x},${y}`;
    })
    .join(" ");
};

const barHeight = (value, max) =>
  `${Math.max((value / Math.max(max, 1)) * 100, value ? 8 : 0)}%`;

const rewardCostEstimate = (rewards, currencyCode, subscribers) => {
  const fixedRewardTotal = rewards
    .filter((reward) => reward.rewardType === "fixed")
    .reduce((sum, reward) => sum + (reward.rewardValue || 0), 0);

  if (!subscribers || fixedRewardTotal === 0) return "Not enough data";
  return formatMoney(fixedRewardTotal / subscribers, currencyCode);
};

export const loader = async ({ request }) => {
  try {
    const shop = await getCurrentShop(request);
    const shopQuery = { shopDomain: shop.shopDomain };
    const currencyCode = shop.currencyCode || shop.currency || "USD";

    const [referralOffers, competitions, participants, referrals, rewards] =
      await Promise.all([
        ReferralDiscountCampaign.find(shopQuery).select("name status").lean(),
        RewardCompetition.find(shopQuery).select("name status").lean(),
        Participant.find(shopQuery)
          .sort({ joinedAt: -1, createdAt: -1 })
          .limit(500)
          .lean(),
        Referral.find(shopQuery).sort({ createdAt: -1 }).limit(1000).lean(),
        Reward.find(shopQuery).sort({ createdAt: -1 }).limit(500).lean(),
      ]);

    const campaignNames = {};
    for (const campaign of [...referralOffers, ...competitions]) {
      campaignNames[campaign._id.toString()] = campaign.name;
    }

    const campaignStats = {};
    for (const campaign of [...referralOffers, ...competitions]) {
      const id = campaign._id.toString();
      campaignStats[id] = {
        id,
        name: campaign.name,
        type: referralOffers.some((offer) => offer._id.toString() === id)
          ? "Referral offer"
          : "Competition",
        participants: 0,
        subscribers: 0,
        rewards: 0,
        usedRewards: 0,
      };
    }

    for (const participant of participants) {
      const campaignId = participant.campaignId?.toString();
      if (!campaignStats[campaignId]) {
        campaignStats[campaignId] = {
          id: campaignId || "unknown",
          name: campaignNames[campaignId] || "Unknown campaign",
          type: campaignTypeLabel(participant.campaignType),
          participants: 0,
          subscribers: 0,
          rewards: 0,
          usedRewards: 0,
        };
      }
      campaignStats[campaignId].participants += 1;
    }

    for (const referral of referrals) {
      const campaignId = referral.campaignId?.toString();
      if (!campaignStats[campaignId]) continue;
      if (referral.subscribed) campaignStats[campaignId].subscribers += 1;
    }

    for (const reward of rewards) {
      const campaignId = reward.campaignId?.toString();
      if (!campaignStats[campaignId]) continue;
      campaignStats[campaignId].rewards += 1;
      if (reward.used) campaignStats[campaignId].usedRewards += 1;
    }

    const serializedCampaignStats = Object.values(campaignStats)
      .map((campaign) => ({
        ...campaign,
        conversionRate: safeRate(campaign.subscribers, campaign.participants),
      }))
      .sort(
        (a, b) =>
          b.subscribers - a.subscribers || b.participants - a.participants,
      );

    const topReferrers = participants
      .filter((participant) => (participant.validReferrals || 0) > 0)
      .sort(
        (a, b) =>
          (b.validReferrals || 0) - (a.validReferrals || 0) ||
          (b.entries || 0) - (a.entries || 0),
      )
      .slice(0, 5)
      .map((participant) => ({
        id: participant._id.toString(),
        name: participant.name || participant.email || "Customer",
        email: participant.email || "No email",
        campaign:
          campaignNames[participant.campaignId?.toString()] ||
          "Unknown campaign",
        validReferrals: participant.validReferrals || 0,
        entries: participant.entries || 0,
      }));

    const totalSubscribers = referrals.filter(
      (referral) => referral.subscribed,
    ).length;
    const totalParticipants = participants.length;
    const rewardsGenerated = rewards.length;
    const rewardsUsed = rewards.filter((reward) => reward.used).length;

    return {
      analytics: {
        currencyCode,
        totals: {
          participants: totalParticipants,
          subscribers: totalSubscribers,
          conversionRate: safeRate(totalSubscribers, totalParticipants),
          rewardCostEstimate: rewardCostEstimate(
            rewards,
            currencyCode,
            totalSubscribers,
          ),
          rewardsGenerated,
          rewardsUsed,
          discountUsageRate: safeRate(rewardsUsed, rewardsGenerated),
        },
        series: buildDateSeries(participants, referrals),
        campaignStats: serializedCampaignStats,
        topReferrers,
        bestReferralOffer:
          serializedCampaignStats.find(
            (campaign) => campaign.type === "Referral offer",
          ) || null,
        bestCompetition:
          serializedCampaignStats.find(
            (campaign) => campaign.type === "Competition",
          ) || null,
      },
      loadError: "",
    };
  } catch {
    return {
      analytics: {
        currencyCode: "USD",
        totals: {
          participants: 0,
          subscribers: 0,
          conversionRate: 0,
          rewardCostEstimate: "Not enough data",
          rewardsGenerated: 0,
          rewardsUsed: 0,
          discountUsageRate: 0,
        },
        series: buildDateSeries([], []),
        campaignStats: [],
        topReferrers: [],
        bestReferralOffer: null,
        bestCompetition: null,
      },
      loadError: "Analytics could not load. Try again.",
    };
  }
};

// eslint-disable-next-line react/prop-types
function LineChart({ series }) {
  const participantPoints = linePoints(series, "participants");
  const subscriberPoints = linePoints(series, "subscribers");

  return (
    <div className="rewardloop-analytics-line-chart">
      <svg
        aria-label="Participants and subscribers over time"
        viewBox="0 0 520 180"
      >
        <polyline className="rewardloop-line-grid" points="0,148 520,148" />
        <polyline className="rewardloop-line-grid" points="0,92 520,92" />
        <polyline className="rewardloop-line-grid" points="0,36 520,36" />
        <polyline
          className="rewardloop-line-participants"
          points={participantPoints}
        />
        <polyline
          className="rewardloop-line-subscribers"
          points={subscriberPoints}
        />
      </svg>
      <div className="rewardloop-chart-labels">
        {series.map((item) => (
          <span key={item.date}>{item.label}</span>
        ))}
      </div>
    </div>
  );
}

// eslint-disable-next-line react/prop-types
function BarChart({ campaigns }) {
  const chartCampaigns = campaigns.slice(0, 6);
  const max = Math.max(
    ...chartCampaigns.map((campaign) => campaign.participants),
    1,
  );

  return (
    <div className="rewardloop-analytics-bar-chart">
      {chartCampaigns.map((campaign) => (
        <div className="rewardloop-bar-item" key={campaign.id}>
          <div className="rewardloop-bar-track">
            <span style={{ height: barHeight(campaign.participants, max) }} />
          </div>
          <strong>{campaign.participants}</strong>
          <small>{campaign.name}</small>
        </div>
      ))}
      {chartCampaigns.length === 0 ? (
        <div className="rewardloop-analytics-empty-chart">
          No campaign data yet.
        </div>
      ) : null}
    </div>
  );
}

export default function Analytics() {
  const { analytics, loadError } = useLoaderData();
  const shopify = useAppBridge();
  const [campaignTypeFilter, setCampaignTypeFilter] = useState("all");

  useEffect(() => {
    if (loadError) {
      shopify.toast.show(loadError, { isError: true });
    }
  }, [loadError, shopify]);

  const filteredCampaigns = useMemo(
    () =>
      analytics.campaignStats.filter(
        (campaign) =>
          campaignTypeFilter === "all" || campaign.type === campaignTypeFilter,
      ),
    [analytics.campaignStats, campaignTypeFilter],
  );

  const totalSeriesParticipants = analytics.series.reduce(
    (sum, item) => sum + item.participants,
    0,
  );
  const totalSeriesSubscribers = analytics.series.reduce(
    (sum, item) => sum + item.subscribers,
    0,
  );

  return (
    <s-page heading="Analytics">
      <s-section>
        <div className="rewardloop-analytics-hero">
          <div>
            <s-text type="strong">See how RewardLoop is performing</s-text>
            <p>
              Track customer joins, referred subscribers, reward activity, and
              your best performing offers and competitions.
            </p>
          </div>
          <div className="rewardloop-analytics-hero-note">
            <span>Last 14 days</span>
          </div>
        </div>
      </s-section>

      <s-section>
        <div className="rewardloop-analytics-kpi-grid">
          <div className="rewardloop-analytics-kpi">
            <span>Total participants</span>
            <strong>{analytics.totals.participants}</strong>
            <small>Customers who joined an offer or competition.</small>
          </div>
          <div className="rewardloop-analytics-kpi">
            <span>Referred subscribers</span>
            <strong>{analytics.totals.subscribers}</strong>
            <small>Friends who subscribed through referrals.</small>
          </div>
          <div className="rewardloop-analytics-kpi">
            <span>Subscribe rate</span>
            <strong>{analytics.totals.conversionRate}%</strong>
            <small>Subscribers compared with participants.</small>
          </div>
          <div className="rewardloop-analytics-kpi">
            <span>Reward cost estimate</span>
            <strong>{analytics.totals.rewardCostEstimate}</strong>
            <small>Fixed rewards divided by referred subscribers.</small>
          </div>
        </div>
      </s-section>

      <s-section>
        <div className="rewardloop-analytics-layout">
          <div className="rewardloop-analytics-main">
            <div className="rewardloop-analytics-card">
              <div className="rewardloop-analytics-card-header">
                <div>
                  <s-text type="strong">Participants and subscribers</s-text>
                  <p>
                    Compare customer joins with friends who subscribed over the
                    last 14 days.
                  </p>
                </div>
                <div className="rewardloop-analytics-legend">
                  <span className="participants">Participants</span>
                  <span className="subscribers">Subscribers</span>
                </div>
              </div>
              <LineChart series={analytics.series} />
              <div className="rewardloop-analytics-chart-summary">
                <span>{totalSeriesParticipants} participants</span>
                <span>{totalSeriesSubscribers} subscribers</span>
              </div>
            </div>

            <div className="rewardloop-analytics-card">
              <div className="rewardloop-analytics-card-header">
                <div>
                  <s-text type="strong">Participants by campaign</s-text>
                  <p>See which offers and competitions attract customers.</p>
                </div>
                <label className="rewardloop-analytics-filter">
                  <span>Show</span>
                  <select
                    onChange={(event) =>
                      setCampaignTypeFilter(event.target.value)
                    }
                    value={campaignTypeFilter}
                  >
                    <option value="all">All campaigns</option>
                    <option value="Referral offer">Referral offers</option>
                    <option value="Competition">Competitions</option>
                  </select>
                </label>
              </div>
              <BarChart campaigns={filteredCampaigns} />
            </div>

            <div className="rewardloop-analytics-card">
              <div className="rewardloop-analytics-card-header">
                <div>
                  <s-text type="strong">Campaign performance</s-text>
                  <p>
                    Review participants, referred subscribers, rewards, and
                    usage by campaign.
                  </p>
                </div>
                <span className="rewardloop-analytics-count">
                  {filteredCampaigns.length} shown
                </span>
              </div>
              <div className="rewardloop-analytics-table-wrap">
                <table className="rewardloop-analytics-table">
                  <thead>
                    <tr>
                      <th>Campaign</th>
                      <th>Type</th>
                      <th>Participants</th>
                      <th>Subscribers</th>
                      <th>Subscribe rate</th>
                      <th>Rewards</th>
                      <th>Used</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCampaigns.map((campaign) => (
                      <tr key={campaign.id}>
                        <td>{campaign.name}</td>
                        <td>{campaign.type}</td>
                        <td>{campaign.participants}</td>
                        <td>{campaign.subscribers}</td>
                        <td>{campaign.conversionRate}%</td>
                        <td>{campaign.rewards}</td>
                        <td>{campaign.usedRewards}</td>
                      </tr>
                    ))}
                    {filteredCampaigns.length === 0 ? (
                      <tr>
                        <td colSpan="7">
                          <div className="rewardloop-analytics-empty-state">
                            No campaign analytics yet.
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <aside className="rewardloop-analytics-side">
            <div className="rewardloop-analytics-side-card">
              <s-text type="strong">Best performers</s-text>
              <div className="rewardloop-analytics-best-grid">
                <div>
                  <span>Best referral offer</span>
                  <strong>
                    {analytics.bestReferralOffer?.name || "No data yet"}
                  </strong>
                  <small>
                    {analytics.bestReferralOffer
                      ? `${analytics.bestReferralOffer.subscribers} subscribers`
                      : "Create a referral offer to start tracking."}
                  </small>
                </div>
                <div>
                  <span>Best competition</span>
                  <strong>
                    {analytics.bestCompetition?.name || "No data yet"}
                  </strong>
                  <small>
                    {analytics.bestCompetition
                      ? `${analytics.bestCompetition.participants} participants`
                      : "Create a competition to compare results."}
                  </small>
                </div>
              </div>
            </div>

            <div className="rewardloop-analytics-side-card">
              <s-text type="strong">Reward activity</s-text>
              <dl className="rewardloop-analytics-summary-list">
                <div>
                  <dt>Rewards generated</dt>
                  <dd>{analytics.totals.rewardsGenerated}</dd>
                </div>
                <div>
                  <dt>Rewards used</dt>
                  <dd>{analytics.totals.rewardsUsed}</dd>
                </div>
                <div>
                  <dt>Usage rate</dt>
                  <dd>{analytics.totals.discountUsageRate}%</dd>
                </div>
              </dl>
            </div>

            <div className="rewardloop-analytics-side-card">
              <s-text type="strong">Top referrers</s-text>
              {analytics.topReferrers.length > 0 ? (
                <div className="rewardloop-analytics-referrer-list">
                  {analytics.topReferrers.map((referrer, index) => (
                    <div key={referrer.id}>
                      <span>{index + 1}</span>
                      <div>
                        <strong>{referrer.name}</strong>
                        <small>
                          {referrer.validReferrals} referrals -{" "}
                          {referrer.campaign}
                        </small>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rewardloop-analytics-helper">
                  Top referrers will appear after customers bring valid friend
                  signups.
                </p>
              )}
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
