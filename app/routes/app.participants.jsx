import { useEffect, useMemo, useState } from "react";
import { useAppBridge } from "@shopify/app-bridge-react";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import Participant from "../models/Participant.server";
import ReferralDiscountCampaign from "../models/ReferralDiscountCampaign.server";
import RewardCompetition from "../models/RewardCompetition.server";
import { getCurrentShop } from "../utils/getCurrentShop.server";
import participantsStyles from "../styles/participants.css?url";

export const links = () => [{ rel: "stylesheet", href: participantsStyles }];

const campaignTypeLabels = {
  referral_discount: "Referral offer",
  referral: "Referral offer",
  reward_competition: "Competition",
  competition: "Competition",
};

const rewardStatusLabels = {
  claimed: "Reward claimed",
  generated: "Reward ready",
  unlocked: "Reward unlocked",
  pending: "No reward yet",
};

const formatDate = (dateValue) => {
  if (!dateValue) return "Not set";

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(dateValue));
};

const displayName = (participant) =>
  participant.name || participant.email || "Customer";

const rewardStatus = (participant) => {
  if (participant.rewardClaimed) return "claimed";
  if (participant.rewardGenerated) return "generated";
  if (participant.rewardUnlocked) return "unlocked";
  return "pending";
};

const serializeParticipant = (participant, campaignNames) => {
  const status = rewardStatus(participant);
  const campaignId = participant.campaignId?.toString();

  return {
    id: participant._id.toString(),
    name: displayName(participant),
    email: participant.email || "No email",
    phone: participant.phone || "",
    campaignId,
    campaignName: campaignNames[campaignId] || "Unknown campaign",
    campaignType: participant.campaignType || "referral",
    campaignCategory: String(participant.campaignType || "").includes(
      "competition",
    )
      ? "competition"
      : "referral",
    campaignTypeLabel:
      campaignTypeLabels[participant.campaignType] || "Referral offer",
    customerId: participant.customerId || "",
    referralCode: participant.referralCode || "Not created",
    referralLink: participant.referralLink || "",
    validReferrals: participant.validReferrals || 0,
    entries: participant.entries || 0,
    rewardStatus: status,
    rewardStatusLabel: rewardStatusLabels[status],
    isWinner: Boolean(participant.isWinner),
    riskLabel: participant.riskLabel || "normal",
    joinedAt: participant.joinedAt?.toISOString(),
  };
};

export const loader = async ({ request }) => {
  try {
    const shop = await getCurrentShop(request);
    const participants = await Participant.find({ shopDomain: shop.shopDomain })
      .sort({ joinedAt: -1, updatedAt: -1 })
      .limit(100)
      .lean();

    const campaignIds = [
      ...new Set(
        participants
          .map((participant) => participant.campaignId?.toString())
          .filter(Boolean),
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
      participants: participants.map((participant) =>
        serializeParticipant(participant, campaignNames),
      ),
      loadError: "",
    };
  } catch {
    return {
      participants: [],
      loadError: "Participants could not load. Try again.",
    };
  }
};

export default function Participants() {
  const { participants, loadError } = useLoaderData();
  const shopify = useAppBridge();
  const [searchValue, setSearchValue] = useState("");
  const [campaignFilter, setCampaignFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedParticipantId, setSelectedParticipantId] = useState(
    participants[0]?.id || "",
  );

  useEffect(() => {
    if (loadError) {
      shopify.toast.show(loadError, { isError: true });
    }
  }, [loadError, shopify]);

  const campaignOptions = useMemo(
    () =>
      [
        ...new Map(
          participants.map((participant) => [
            participant.campaignId,
            participant.campaignName,
          ]),
        ).entries(),
      ].filter(([id]) => Boolean(id)),
    [participants],
  );

  const filteredParticipants = useMemo(
    () =>
      participants.filter((participant) => {
        const searchText =
          `${participant.name} ${participant.email} ${participant.referralCode} ${participant.campaignName}`.toLowerCase();
        const matchesSearch = searchText.includes(
          searchValue.trim().toLowerCase(),
        );
        const matchesCampaign =
          campaignFilter === "all" || participant.campaignId === campaignFilter;
        const matchesType =
          typeFilter === "all" || participant.campaignCategory === typeFilter;
        const matchesStatus =
          statusFilter === "all" ||
          (statusFilter === "suspicious" &&
            participant.riskLabel !== "normal") ||
          (statusFilter === "winner" && participant.isWinner) ||
          participant.rewardStatus === statusFilter;

        return matchesSearch && matchesCampaign && matchesType && matchesStatus;
      }),
    [campaignFilter, participants, searchValue, statusFilter, typeFilter],
  );

  const selectedParticipant =
    participants.find(
      (participant) => participant.id === selectedParticipantId,
    ) ||
    filteredParticipants[0] ||
    participants[0];

  const stats = useMemo(
    () => ({
      total: participants.length,
      rewarded: participants.filter(
        (participant) => participant.rewardStatus !== "pending",
      ).length,
      suspicious: participants.filter(
        (participant) => participant.riskLabel !== "normal",
      ).length,
      winners: participants.filter((participant) => participant.isWinner)
        .length,
    }),
    [participants],
  );

  const showUnavailableAction = (message) => {
    shopify.toast.show(message, { isError: true });
  };

  return (
    <s-page heading="Participants">
      <s-section>
        <div className="rewardloop-participants-hero">
          <div>
            <s-text type="strong">Customers who joined your offers</s-text>
            <p>
              View customers who joined referral offers or competitions, check
              their referral activity, and review reward status.
            </p>
          </div>
          <div className="rewardloop-participants-hero-note">
            <span>Latest 100 customers</span>
          </div>
        </div>
      </s-section>

      <s-section>
        <div className="rewardloop-participants-kpi-grid">
          <div className="rewardloop-participants-kpi">
            <span>Total participants</span>
            <strong>{stats.total}</strong>
            <small>Customers who joined any offer or competition.</small>
          </div>
          <div className="rewardloop-participants-kpi">
            <span>Rewards earned</span>
            <strong>{stats.rewarded}</strong>
            <small>Customers with unlocked, ready, or claimed rewards.</small>
          </div>
          <div className="rewardloop-participants-kpi">
            <span>Needs review</span>
            <strong>{stats.suspicious}</strong>
            <small>Participants marked with a risk label.</small>
          </div>
          <div className="rewardloop-participants-kpi">
            <span>Winners</span>
            <strong>{stats.winners}</strong>
            <small>Customers selected as competition winners.</small>
          </div>
        </div>
      </s-section>

      <s-section>
        <div className="rewardloop-participants-layout">
          <div className="rewardloop-participants-card">
            <div className="rewardloop-participants-header">
              <div>
                <s-text type="strong">Participant list</s-text>
                <p>Search by customer, email, campaign, or referral code.</p>
              </div>
              <span>{filteredParticipants.length} shown</span>
            </div>

            <div className="rewardloop-participants-toolbar">
              <label className="rewardloop-participants-field">
                <span>Search participants</span>
                <input
                  onChange={(event) => setSearchValue(event.target.value)}
                  placeholder="Search by name, email, or referral code"
                  value={searchValue}
                />
              </label>
              <label className="rewardloop-participants-field">
                <span>Campaign</span>
                <select
                  onChange={(event) => setCampaignFilter(event.target.value)}
                  value={campaignFilter}
                >
                  <option value="all">All campaigns</option>
                  {campaignOptions.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="rewardloop-participants-field">
                <span>Type</span>
                <select
                  onChange={(event) => setTypeFilter(event.target.value)}
                  value={typeFilter}
                >
                  <option value="all">All types</option>
                  <option value="referral">Referral offers</option>
                  <option value="competition">Competitions</option>
                </select>
              </label>
              <label className="rewardloop-participants-field">
                <span>Status</span>
                <select
                  onChange={(event) => setStatusFilter(event.target.value)}
                  value={statusFilter}
                >
                  <option value="all">All statuses</option>
                  <option value="pending">Not rewarded</option>
                  <option value="unlocked">Reward unlocked</option>
                  <option value="generated">Reward ready</option>
                  <option value="claimed">Reward claimed</option>
                  <option value="suspicious">Needs review</option>
                  <option value="winner">Winner</option>
                </select>
              </label>
            </div>

            {filteredParticipants.length > 0 ? (
              <div className="rewardloop-participants-table-wrap">
                <table className="rewardloop-participants-table">
                  <thead>
                    <tr>
                      <th>Participant</th>
                      <th>Email</th>
                      <th>Campaign</th>
                      <th>Type</th>
                      <th>Referral code</th>
                      <th>Valid referrals</th>
                      <th>Entries</th>
                      <th>Reward status</th>
                      <th>Joined</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredParticipants.map((participant) => (
                      <tr
                        className={
                          selectedParticipant?.id === participant.id
                            ? "rewardloop-participants-selected-row"
                            : ""
                        }
                        key={participant.id}
                      >
                        <td>
                          <div className="rewardloop-participant-name">
                            <strong>{participant.name}</strong>
                            <small>
                              {participant.isWinner
                                ? "Competition winner"
                                : "Customer"}
                            </small>
                          </div>
                        </td>
                        <td>{participant.email}</td>
                        <td>{participant.campaignName}</td>
                        <td>{participant.campaignTypeLabel}</td>
                        <td>{participant.referralCode}</td>
                        <td>{participant.validReferrals}</td>
                        <td>{participant.entries}</td>
                        <td>
                          <span
                            className={`rewardloop-participants-status rewardloop-participants-status-${participant.rewardStatus}`}
                          >
                            {participant.rewardStatusLabel}
                          </span>
                        </td>
                        <td>{formatDate(participant.joinedAt)}</td>
                        <td>
                          <div className="rewardloop-participants-actions">
                            <button
                              className="rewardloop-participants-button"
                              onClick={() =>
                                setSelectedParticipantId(participant.id)
                              }
                              type="button"
                            >
                              View
                            </button>
                            <button
                              className="rewardloop-participants-button"
                              onClick={() =>
                                showUnavailableAction(
                                  "Review actions will be connected after referral tracking is built.",
                                )
                              }
                              type="button"
                            >
                              Review
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rewardloop-participants-empty-state">
                <strong>No participants found</strong>
                <p>
                  Customers will appear here after they join a referral offer or
                  reward competition.
                </p>
              </div>
            )}
          </div>

          <aside className="rewardloop-participants-side">
            <div className="rewardloop-participants-side-card">
              {selectedParticipant ? (
                <>
                  <div className="rewardloop-participants-profile">
                    <span>{selectedParticipant.name.slice(0, 1)}</span>
                    <div>
                      <s-text type="strong">{selectedParticipant.name}</s-text>
                      <p>{selectedParticipant.email}</p>
                    </div>
                  </div>

                  <dl className="rewardloop-participants-summary-list">
                    <div>
                      <dt>Campaign</dt>
                      <dd>{selectedParticipant.campaignName}</dd>
                    </div>
                    <div>
                      <dt>Campaign type</dt>
                      <dd>{selectedParticipant.campaignTypeLabel}</dd>
                    </div>
                    <div>
                      <dt>Referral code</dt>
                      <dd>{selectedParticipant.referralCode}</dd>
                    </div>
                    <div>
                      <dt>Valid referrals</dt>
                      <dd>{selectedParticipant.validReferrals}</dd>
                    </div>
                    <div>
                      <dt>Entries</dt>
                      <dd>{selectedParticipant.entries}</dd>
                    </div>
                    <div>
                      <dt>Reward status</dt>
                      <dd>{selectedParticipant.rewardStatusLabel}</dd>
                    </div>
                    <div>
                      <dt>Risk label</dt>
                      <dd>
                        {selectedParticipant.riskLabel === "normal"
                          ? "No issue"
                          : selectedParticipant.riskLabel}
                      </dd>
                    </div>
                    <div>
                      <dt>Joined</dt>
                      <dd>{formatDate(selectedParticipant.joinedAt)}</dd>
                    </div>
                  </dl>

                  <div className="rewardloop-participants-side-actions">
                    <button
                      className="rewardloop-participants-button rewardloop-participants-button-primary"
                      onClick={() =>
                        showUnavailableAction(
                          "Manual rewards will be connected when reward delivery is built.",
                        )
                      }
                      type="button"
                    >
                      Send reward manually
                    </button>
                    <button
                      className="rewardloop-participants-button"
                      onClick={() =>
                        showUnavailableAction(
                          "Suspicious review actions are not connected yet.",
                        )
                      }
                      type="button"
                    >
                      Mark suspicious
                    </button>
                  </div>
                </>
              ) : (
                <div className="rewardloop-participants-empty-side">
                  <s-text type="strong">No customer selected</s-text>
                  <p>
                    Select a participant to view referral activity and reward
                    details.
                  </p>
                </div>
              )}
            </div>

            <div className="rewardloop-participants-side-card">
              <s-text type="strong">What to review</s-text>
              <div className="rewardloop-participants-tip-list">
                <div>
                  <span>1</span>
                  <p>
                    Check customers with many referrals before sending rewards.
                  </p>
                </div>
                <div>
                  <span>2</span>
                  <p>Review suspicious labels before approving a referral.</p>
                </div>
                <div>
                  <span>3</span>
                  <p>
                    Use winners to confirm competition results after it ends.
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
