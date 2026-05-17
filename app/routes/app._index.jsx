import { useState } from "react";
import { useFetcher, useLoaderData, useNavigate } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import ReferralDiscountCampaign from "../models/ReferralDiscountCampaign.server";
import RewardCompetition from "../models/RewardCompetition.server";
import Participant from "../models/Participant.server";
import Referral from "../models/Referral.server";
import Reward from "../models/Reward.server";
import Shop from "../models/Shop.server";
import { getCurrentShop } from "../utils/getCurrentShop.server";
import { shopifyApiKey } from "../shopify.server";
import dashboardStyles from "../styles/dashboard.css?url";

const appEmbedHandle = "rewardloop-embed";

const buildThemeEditorUrl = (shopDomain) => {
  const activationQuery = shopifyApiKey
    ? `&activateAppId=${encodeURIComponent(`${shopifyApiKey}/${appEmbedHandle}`)}`
    : "";

  return `https://${shopDomain}/admin/themes/current/editor?context=apps${activationQuery}`;
};

export const loader = async ({ request }) => {
  const shop = await getCurrentShop(request);
  const shopQuery = { shopDomain: shop.shopDomain };

  const [
    referralCampaigns,
    activeReferralDiscounts,
    activeCompetitions,
    totalParticipants,
    validFriendSubscribers,
    rewardsGenerated,
    discountCodesUsed,
  ] = await Promise.all([
    ReferralDiscountCampaign.countDocuments(shopQuery),
    ReferralDiscountCampaign.countDocuments({
      ...shopQuery,
      status: "active",
    }),
    RewardCompetition.countDocuments({
      ...shopQuery,
      status: "active",
    }),
    Participant.countDocuments(shopQuery),
    Referral.countDocuments({
      ...shopQuery,
      subscribed: true,
      counted: true,
    }),
    Reward.countDocuments(shopQuery),
    Reward.countDocuments({
      ...shopQuery,
      used: true,
    }),
  ]);

  const subscriptionStarted = Boolean(
    shop.setupGuide?.subscriptionStarted ||
    shop.billingStatus === "active" ||
    shop.plan,
  );
  const themeAppEmbedEnabled = Boolean(
    shop.setupGuide?.themeAppEmbedEnabled || shop.appEmbedEnabled,
  );
  const referralOfferCreated = Boolean(
    shop.setupGuide?.referralOfferCreated || referralCampaigns > 0,
  );
  const setupSteps = {
    subscriptionStarted,
    themeAppEmbedEnabled,
    referralOfferCreated,
  };
  const setupComplete = Object.values(setupSteps).every(Boolean);

  return {
    shopDomain: shop.shopDomain,
    themeEditorUrl: buildThemeEditorUrl(shop.shopDomain),
    setupGuide: {
      open: setupComplete ? false : !shop.setupGuide?.collapsed,
      complete: setupComplete,
      steps: setupSteps,
    },
    kpis: {
      totalCampaigns: referralCampaigns + activeCompetitions,
      activeReferralDiscounts,
      activeCompetitions,
      totalParticipants,
      validFriendSubscribers,
      rewardsGenerated,
      discountCodesUsed,
      estimatedNewCustomers: validFriendSubscribers,
    },
  };
};

export const action = async ({ request }) => {
  const shop = await getCurrentShop(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "setupGuideCollapsed") {
    await Shop.updateOne(
      { shopDomain: shop.shopDomain },
      {
        $set: {
          "setupGuide.collapsed": formData.get("collapsed") === "true",
        },
      },
    );

    return { ok: true };
  }

  if (intent === "themeEmbedOpened") {
    await Shop.updateOne(
      { shopDomain: shop.shopDomain },
      {
        $set: {
          appEmbedEnabled: true,
          "setupGuide.themeAppEmbedEnabled": true,
        },
      },
    );

    return { ok: true };
  }

  return { ok: false };
};

export const links = () => [{ rel: "stylesheet", href: dashboardStyles }];

const kpiCards = [
  {
    key: "totalCampaigns",
    label: "Total offers",
    helper: "Referral offers and competitions created.",
  },
  {
    key: "activeReferralDiscounts",
    label: "Active referral offers",
    helper: "Offers currently visible to customers.",
  },
  {
    key: "activeCompetitions",
    label: "Active competitions",
    helper: "Invite-to-win campaigns currently running.",
  },
  {
    key: "totalParticipants",
    label: "Total participants",
    helper: "Customers who joined your offers or competitions.",
  },
  {
    key: "validFriendSubscribers",
    label: "Valid friend subscribers",
    helper: "Friends counted as valid referrals",
  },
  {
    key: "rewardsGenerated",
    label: "Rewards generated",
    helper: "Rewards created for customers",
  },
  {
    key: "discountCodesUsed",
    label: "Discount codes used",
    helper: "Generated rewards redeemed in Shopify",
  },
  {
    key: "estimatedNewCustomers",
    label: "Estimated new customers",
    helper: "Approximate new shoppers attracted",
  },
];

export default function Dashboard() {
  const { kpis, setupGuide, shopDomain, themeEditorUrl } = useLoaderData();
  const fetcher = useFetcher();
  const navigate = useNavigate();
  const [setupOpen, setSetupOpen] = useState(setupGuide.open);

  const stepStatus = (isComplete, stepKey) => {
    if (isComplete) {
      return {
        label: "Completed",
        className: "rewardloop-step-badge-completed",
      };
    }

    const nextStep =
      (!setupGuide.steps.subscriptionStarted && stepKey === "subscription") ||
      (setupGuide.steps.subscriptionStarted &&
        !setupGuide.steps.themeAppEmbedEnabled &&
        stepKey === "theme") ||
      (setupGuide.steps.subscriptionStarted &&
        setupGuide.steps.themeAppEmbedEnabled &&
        !setupGuide.steps.referralOfferCreated &&
        stepKey === "offer");

    return {
      label: nextStep ? "Next step" : "Required",
      className: nextStep
        ? "rewardloop-step-badge-next"
        : "rewardloop-step-badge-required",
    };
  };

  const saveSetupCollapsed = (collapsed) => {
    const formData = new FormData();
    formData.set("intent", "setupGuideCollapsed");
    formData.set("collapsed", String(collapsed));
    fetcher.submit(formData, { method: "post" });
  };

  const toggleSetupGuide = () => {
    setSetupOpen((current) => {
      saveSetupCollapsed(current);
      return !current;
    });
  };

  const openThemeEditor = () => {
    const formData = new FormData();
    formData.set("intent", "themeEmbedOpened");
    fetcher.submit(formData, { method: "post" });
    window.open(themeEditorUrl, "_blank", "noopener,noreferrer");
  };

  const subscriptionStatus = stepStatus(
    setupGuide.steps.subscriptionStarted,
    "subscription",
  );
  const themeStatus = stepStatus(
    setupGuide.steps.themeAppEmbedEnabled,
    "theme",
  );
  const offerStatus = stepStatus(
    setupGuide.steps.referralOfferCreated,
    "offer",
  );

  return (
    <s-page heading="Dashboard">
      <s-section>
        <details
          className="rewardloop-setup-guide"
          onToggle={(event) => {
            const nextOpen = event.currentTarget.open;
            setSetupOpen(nextOpen);
            saveSetupCollapsed(!nextOpen);
          }}
          open={setupOpen}
        >
          <summary>
            <div>
              <s-text type="strong">Get RewardLoop ready</s-text>
              <p>
                Complete these steps to show referral offers on your storefront
                and start tracking referrals.
              </p>
            </div>
            <button
              aria-label={
                setupOpen ? "Collapse setup guide" : "Expand setup guide"
              }
              className="setup-toggle-button"
              onClick={(event) => {
                event.preventDefault();
                toggleSetupGuide();
              }}
              title={setupOpen ? "Collapse setup guide" : "Expand setup guide"}
              type="button"
            >
              {setupOpen ? "^" : "v"}
            </button>
          </summary>

          <div className="rewardloop-setup-steps">
            <div className="rewardloop-setup-step">
              <span>1</span>
              <div>
                <div className="rewardloop-setup-step-title">
                  <s-text type="strong">Choose your plan</s-text>
                  <span
                    className={`rewardloop-step-badge ${subscriptionStatus.className}`}
                  >
                    {subscriptionStatus.label}
                  </span>
                </div>
                <p>
                  Select a plan to activate RewardLoop for your store. You can
                  start with the Free plan while testing.
                </p>
              </div>
              <button
                className="rewardloop-dashboard-button"
                onClick={() => navigate("/app/billing")}
                type="button"
              >
                Choose plan
              </button>
            </div>

            <div className="rewardloop-setup-step">
              <span>2</span>
              <div>
                <div className="rewardloop-setup-step-title">
                  <s-text type="strong">Enable storefront widget</s-text>
                  <span
                    className={`rewardloop-step-badge ${themeStatus.className}`}
                  >
                    {themeStatus.label}
                  </span>
                </div>
                <p>
                  Turn on the RewardLoop app embed so customers can see referral
                  offers on your store.
                </p>
                <small>Store: {shopDomain}</small>
                <small>
                  In the theme editor, go to App embeds, enable RewardLoop
                  Embed, and click Save.
                </small>
              </div>
              <button
                className="rewardloop-dashboard-button"
                onClick={openThemeEditor}
                type="button"
              >
                Open theme editor
              </button>
            </div>

            <div className="rewardloop-setup-step">
              <span>3</span>
              <div>
                <div className="rewardloop-setup-step-title">
                  <s-text type="strong">
                    Create your first referral offer
                  </s-text>
                  <span
                    className={`rewardloop-step-badge ${offerStatus.className}`}
                  >
                    {offerStatus.label}
                  </span>
                </div>
                <p>
                  Create an offer that lets customers invite friends and unlock
                  rewards.
                </p>
              </div>
              <button
                className="rewardloop-dashboard-button rewardloop-dashboard-button-primary"
                onClick={() => navigate("/app/referral-discounts/new")}
                type="button"
              >
                Create referral offer
              </button>
            </div>
          </div>
        </details>
      </s-section>

      <s-section>
        <div className="rewardloop-dashboard-header">
          <div>
            <s-text type="strong">Performance overview</s-text>
            <p>
              Track how your referral offers and competitions are performing.
            </p>
          </div>
        </div>
      </s-section>

      <s-section>
        <div className="rewardloop-dashboard-kpi-grid">
          {kpiCards.map((card) => (
            <div className="rewardloop-dashboard-kpi" key={card.key}>
              <span>{card.label}</span>
              <strong>{kpis[card.key]}</strong>
              <small>{card.helper}</small>
            </div>
          ))}
        </div>
      </s-section>

      <s-section>
        <div className="rewardloop-dashboard-grid">
          <div className="rewardloop-dashboard-card">
            <s-text type="strong">Next actions</s-text>
            <div className="rewardloop-action-list">
              <button onClick={() => navigate("/app/referral-discounts/new")}>
                <strong>Create a referral offer</strong>
                <small>Start with a simple customer and friend reward.</small>
              </button>
              <button onClick={() => navigate("/app/reward-competitions")}>
                <strong>Plan a reward competition</strong>
                <small>
                  Use invite-to-win campaigns after referral offers.
                </small>
              </button>
              <button onClick={() => navigate("/app/analytics")}>
                <strong>Review analytics</strong>
                <small>
                  Use performance data once campaigns start running.
                </small>
              </button>
            </div>
          </div>

          <div className="rewardloop-dashboard-card">
            <s-text type="strong">Recent activity</s-text>
            <div className="rewardloop-empty-dashboard">
              <strong>No activity yet</strong>
              <p>
                Activity will show here when customers join, friends subscribe,
                rewards unlock, and discount codes are used.
              </p>
            </div>
          </div>
        </div>
      </s-section>
    </s-page>
  );
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
