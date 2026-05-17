import { useEffect, useMemo, useState } from "react";
import { useLoaderData, useNavigate } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import Participant from "../models/Participant.server";
import RewardCompetition from "../models/RewardCompetition.server";
import { getCurrentShop } from "../utils/getCurrentShop.server";
import { rewardValueLabel } from "../utils/currency";
import rewardCompetitionsStyles from "../styles/reward-competitions.css?url";

export const loader = async ({ request }) => {
  await authenticate.admin(request);

  try {
    const shop = await getCurrentShop(request);
    const currencyCode = shop.currencyCode || shop.currency || "USD";
    const competitions = await RewardCompetition.find({
      shopDomain: shop.shopDomain,
    })
      .sort({ updatedAt: -1 })
      .lean();

    const serializedCompetitions = await Promise.all(
      competitions.map(async (competition) => {
        const participantRows = await Participant.find({
          shopDomain: shop.shopDomain,
          campaignId: competition._id,
        })
          .sort({ validReferrals: -1, entries: -1, joinedAt: 1 })
          .limit(10)
          .lean();

        const referralCount = participantRows.reduce(
          (sum, participant) => sum + (participant.validReferrals || 0),
          0,
        );

        return {
          id: competition._id.toString(),
          name: competition.name || "Untitled competition",
          status: competition.status || "draft",
          type: competition.competitionType || "most_invites",
          reward:
            competition.reward?.type && competition.reward.type !== "custom"
              ? rewardValueLabel(
                  competition.reward.type,
                  competition.reward.value,
                  competition.reward.rewardCurrencyCode || currencyCode,
                )
              : competition.reward?.description || "Custom reward",
          participants: participantRows.length,
          referrals: referralCount,
          endDate: competition.endDate
            ? new Date(competition.endDate).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })
            : "No end date",
          winnerStatus: competition.winnerSettings?.winnerSelected
            ? "Selected"
            : "Not selected",
          leaderboard: participantRows.map((participant, index) => ({
            id: participant._id.toString(),
            rank: index + 1,
            name: displayParticipantName(participant),
            validReferrals: participant.validReferrals || 0,
            entries: participant.entries || 0,
            isWinner: Boolean(participant.isWinner),
          })),
        };
      }),
    );

    return {
      competitions: serializedCompetitions,
      loadError: "",
    };
  } catch {
    return {
      competitions: [],
      loadError: "Reward competitions could not load. Try again.",
    };
  }
};

export const links = () => [
  { rel: "stylesheet", href: rewardCompetitionsStyles },
];

const setupTips = [
  "Use a clear reward customers can understand quickly.",
  "Show a leaderboard when you want customers to compete publicly.",
  "Protect customer privacy with masked emails or anonymous names.",
];

const statusLabel = (status) =>
  ({
    active: "Active",
    draft: "Draft",
    paused: "Paused",
    ended: "Ended",
  })[status] || "Draft";

const winnerTypeLabel = (type) =>
  type === "random_winner" ? "Random winner" : "Most referrals wins";

const displayParticipantName = (participant) => {
  if (participant.name) return participant.name;
  if (!participant.email) return "Customer";

  const [name, domain] = participant.email.split("@");
  if (!domain) return "Customer";

  return `${name.slice(0, 2)}***@${domain}`;
};

export default function RewardCompetitions() {
  const { competitions, loadError } = useLoaderData();
  const navigate = useNavigate();
  const shopify = useAppBridge();
  const [searchValue, setSearchValue] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [leaderboardCompetitionId, setLeaderboardCompetitionId] = useState("");

  const filteredCompetitions = useMemo(
    () =>
      competitions.filter((competition) => {
        const matchesSearch = competition.name
          .toLowerCase()
          .includes(searchValue.trim().toLowerCase());
        const matchesStatus =
          statusFilter === "all" || competition.status === statusFilter;
        const matchesType =
          typeFilter === "all" || competition.type === typeFilter;

        return matchesSearch && matchesStatus && matchesType;
      }),
    [competitions, searchValue, statusFilter, typeFilter],
  );

  const activeCount = competitions.filter(
    (competition) => competition.status === "active",
  ).length;
  const totalParticipants = competitions.reduce(
    (sum, competition) => sum + competition.participants,
    0,
  );
  const totalReferrals = competitions.reduce(
    (sum, competition) => sum + competition.referrals,
    0,
  );
  const leaderboardCompetition = competitions.find(
    (competition) => competition.id === leaderboardCompetitionId,
  );

  const openLeaderboard = (competition) => {
    setLeaderboardCompetitionId(competition.id);
    shopify.toast.show(`Showing leaderboard for ${competition.name}.`);
  };

  useEffect(() => {
    if (loadError) {
      shopify.toast.show(loadError, { isError: true });
    }
  }, [loadError, shopify]);

  return (
    <s-page heading="Reward competitions">
      <s-section>
        <div className="rewardloop-competition-hero">
          <div>
            <s-text type="strong">Run share-to-win competitions</s-text>
            <p>Let customers invite friends for a chance to win a reward.</p>
          </div>
          <button
            className="rewardloop-competition-button rewardloop-competition-button-primary"
            onClick={() => navigate("/app/reward-competitions/new")}
            type="button"
          >
            Create competition
          </button>
        </div>
      </s-section>

      <s-section>
        <div className="rewardloop-competition-kpi-grid">
          <div className="rewardloop-competition-kpi">
            <span>Total competitions</span>
            <strong>{competitions.length}</strong>
            <small>All competitions created.</small>
          </div>
          <div className="rewardloop-competition-kpi">
            <span>Active competitions</span>
            <strong>{activeCount}</strong>
            <small>Competitions currently shown on your store.</small>
          </div>
          <div className="rewardloop-competition-kpi">
            <span>Customers joined</span>
            <strong>{totalParticipants}</strong>
            <small>Customers who joined a competition.</small>
          </div>
          <div className="rewardloop-competition-kpi">
            <span>Valid referrals</span>
            <strong>{totalReferrals}</strong>
            <small>Friend signups counted from competitions.</small>
          </div>
        </div>
      </s-section>

      <s-section>
        <div className="rewardloop-competition-layout">
          <div className="rewardloop-competition-card">
            <div className="rewardloop-competition-header">
              <div>
                <s-text type="strong">Your competitions</s-text>
                <p>View and manage your share-to-win competitions.</p>
              </div>
              <span>{filteredCompetitions.length} shown</span>
            </div>

            <div className="rewardloop-competition-toolbar">
              <label className="rewardloop-competition-field">
                <span>Search competitions</span>
                <input
                  onChange={(event) => setSearchValue(event.target.value)}
                  placeholder="Search by competition name"
                  value={searchValue}
                />
              </label>
              <label className="rewardloop-competition-field">
                <span>Status</span>
                <select
                  onChange={(event) => setStatusFilter(event.target.value)}
                  value={statusFilter}
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="draft">Draft</option>
                  <option value="paused">Paused</option>
                  <option value="ended">Ended</option>
                </select>
              </label>
              <label className="rewardloop-competition-field">
                <span>Winner type</span>
                <select
                  onChange={(event) => setTypeFilter(event.target.value)}
                  value={typeFilter}
                >
                  <option value="all">All winner types</option>
                  <option value="most_invites">Most referrals wins</option>
                  <option value="random_winner">Random winner</option>
                </select>
              </label>
            </div>

            <div className="rewardloop-competition-table-wrap">
              <table className="rewardloop-competition-table">
                <thead>
                  <tr>
                    <th>Competition</th>
                    <th>Status</th>
                    <th>Winner type</th>
                    <th>Reward</th>
                    <th>Customers joined</th>
                    <th>Valid referrals</th>
                    <th>End date</th>
                    <th>Winner</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCompetitions.map((competition) => (
                    <tr key={competition.id}>
                      <td>
                        <div className="rewardloop-competition-name">
                          <strong>{competition.name}</strong>
                          <small>Invite friends to enter</small>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`rewardloop-competition-status rewardloop-competition-status-${competition.status}`}
                        >
                          {statusLabel(competition.status)}
                        </span>
                      </td>
                      <td>{winnerTypeLabel(competition.type)}</td>
                      <td>{competition.reward}</td>
                      <td>{competition.participants}</td>
                      <td>{competition.referrals}</td>
                      <td>{competition.endDate}</td>
                      <td>{competition.winnerStatus}</td>
                      <td>
                        <div className="rewardloop-competition-actions">
                          <button
                            className="rewardloop-competition-button"
                            onClick={() =>
                              navigate(
                                `/app/reward-competitions/new?edit=${competition.id}`,
                              )
                            }
                            type="button"
                          >
                            Edit
                          </button>
                          <button
                            className={`rewardloop-competition-button ${
                              leaderboardCompetitionId === competition.id
                                ? "rewardloop-competition-button-selected"
                                : ""
                            }`}
                            onClick={() => openLeaderboard(competition)}
                            type="button"
                          >
                            Leaderboard
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredCompetitions.length === 0 ? (
                    <tr>
                      <td colSpan="9">
                        <div className="rewardloop-competition-empty-state">
                          <strong>No competitions found</strong>
                          <p>
                            Create a share-to-win competition to start tracking
                            customers and referrals.
                          </p>
                          <button
                            className="rewardloop-competition-button rewardloop-competition-button-primary"
                            onClick={() =>
                              navigate("/app/reward-competitions/new")
                            }
                            type="button"
                          >
                            Create competition
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>

          <aside className="rewardloop-competition-side">
            {leaderboardCompetition ? (
              <div className="rewardloop-competition-side-card">
                <div className="rewardloop-competition-side-heading">
                  <div>
                    <s-text type="strong">Leaderboard</s-text>
                    <p>{leaderboardCompetition.name}</p>
                  </div>
                  <button
                    aria-label="Close leaderboard"
                    className="rewardloop-competition-close-button"
                    onClick={() => setLeaderboardCompetitionId("")}
                    type="button"
                  >
                    x
                  </button>
                </div>

                <dl className="rewardloop-competition-summary-list">
                  <div>
                    <dt>Customers joined</dt>
                    <dd>{leaderboardCompetition.participants}</dd>
                  </div>
                  <div>
                    <dt>Valid referrals</dt>
                    <dd>{leaderboardCompetition.referrals}</dd>
                  </div>
                  <div>
                    <dt>Winner type</dt>
                    <dd>{winnerTypeLabel(leaderboardCompetition.type)}</dd>
                  </div>
                </dl>

                {leaderboardCompetition.leaderboard.length > 0 ? (
                  <div className="rewardloop-competition-leaderboard-list">
                    {leaderboardCompetition.leaderboard.map((participant) => (
                      <div
                        className="rewardloop-competition-leaderboard-row"
                        key={participant.id}
                      >
                        <span>{participant.rank}</span>
                        <div>
                          <strong>{participant.name}</strong>
                          <small>
                            {participant.validReferrals} valid referrals -{" "}
                            {participant.entries} entries
                          </small>
                        </div>
                        {participant.isWinner ? <em>Winner</em> : null}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rewardloop-competition-empty-leaderboard">
                    <strong>No leaderboard yet</strong>
                    <p>
                      Customers will appear here after they join this
                      competition and bring valid friend signups.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="rewardloop-competition-side-card">
                <s-text type="strong">Tips for better competitions</s-text>
                <div className="rewardloop-competition-tip-list">
                  {setupTips.map((tip, index) => (
                    <div key={tip}>
                      <span>{index + 1}</span>
                      <p>{tip}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rewardloop-competition-side-card">
              <s-text type="strong">Recommended first competition</s-text>
              <p className="rewardloop-competition-helper">
                Start with a random winner competition. It is simple for
                customers to understand and easy for merchants to manage.
              </p>
              <dl className="rewardloop-competition-summary-list">
                <div>
                  <dt>Winner type</dt>
                  <dd>Random winner</dd>
                </div>
                <div>
                  <dt>Customer joins when</dt>
                  <dd>Friend subscribes</dd>
                </div>
                <div>
                  <dt>Reward</dt>
                  <dd>Store credit</dd>
                </div>
              </dl>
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
