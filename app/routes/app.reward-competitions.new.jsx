import { useEffect, useMemo, useState } from "react";
import { useFetcher, useLoaderData, useNavigate } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import RewardCompetition from "../models/RewardCompetition.server";
import { getCurrentShop } from "../utils/getCurrentShop.server";
import { formatMoney, rewardValueLabel } from "../utils/currency";
import rewardCompetitionsStyles from "../styles/reward-competitions.css?url";

export const loader = async ({ request }) => {
  await authenticate.admin(request);

  const url = new URL(request.url);
  const editId = url.searchParams.get("edit");

  if (!editId || !isMongoId(editId)) {
    const shop = await getCurrentShop(request);
    return {
      competition: null,
      shopSettings: {
        currencyCode: shop.currencyCode || shop.currency || "USD",
        currencySymbol: shop.currencySymbol || "$",
        moneyFormat: shop.moneyFormat || "${{amount}}",
      },
    };
  }

  try {
    const shop = await getCurrentShop(request);
    const shopSettings = {
      currencyCode: shop.currencyCode || shop.currency || "USD",
      currencySymbol: shop.currencySymbol || "$",
      moneyFormat: shop.moneyFormat || "${{amount}}",
    };
    const competition = await RewardCompetition.findOne({
      _id: editId,
      shopDomain: shop.shopDomain,
    }).lean();

    return {
      competition: competition ? competitionToFormData(competition) : null,
      shopSettings,
      loadError: competition ? "" : "The competition could not be found.",
    };
  } catch {
    return {
      competition: null,
      shopSettings: {
        currencyCode: "USD",
        currencySymbol: "$",
        moneyFormat: "${{amount}}",
      },
      loadError: "The competition could not load. Try again.",
    };
  }
};

export const links = () => [
  { rel: "stylesheet", href: rewardCompetitionsStyles },
];

const displayPages = [
  [
    "home",
    "Home page",
    "Show the competition when customers visit your store.",
  ],
  [
    "product",
    "Product pages",
    "Show the competition while customers view products.",
  ],
  [
    "collection",
    "Collection pages",
    "Show the competition while customers browse collections.",
  ],
  [
    "cart",
    "Cart page",
    "Show the competition before customers go to checkout.",
  ],
  ["all", "All pages", "Show the competition across your whole store."],
];

const rewardLabel = (type, value, customText, currencyCode = "USD") => {
  if (type === "custom") return customText || "Custom reward";
  return rewardValueLabel(type, value, currencyCode);
};

const validStatuses = new Set(["draft", "active", "paused", "ended"]);
const validDisplayPages = new Set(displayPages.map(([id]) => id));
const validCompetitionTypes = new Set(["most_invites", "random_winner"]);
const validEntryEvents = new Set(["friend_subscribes", "friend_orders"]);
const validEntryCalculations = new Set(["friend_entry", "participant_entry"]);
const validRewardTypes = new Set([
  "percentage",
  "fixed",
  "free_shipping",
  "custom",
]);
const validParticipantDisplays = new Set([
  "masked_email",
  "first_name",
  "anonymous",
]);
const validTieHandling = new Set(["earliest_joiner", "random_tied"]);
const validRandomPools = new Set(["all", "min_one_referral", "weighted"]);
const validWidgetPositions = new Set(["inline", "bar", "popup"]);
const hexColorPattern = /^#[0-9A-Fa-f]{6}$/;

const isMongoId = (value) => /^[0-9a-fA-F]{24}$/.test(value || "");

const asNumber = (value) => Number(value);

const dateInputValue = (dateValue) =>
  dateValue ? new Date(dateValue).toISOString().slice(0, 10) : "";

const addOneDay = (dateValue) => {
  if (!dateValue) return "";

  const date = new Date(`${dateValue}T00:00:00`);
  date.setDate(date.getDate() + 1);
  return date.toISOString().slice(0, 10);
};

const competitionToFormData = (competition) => ({
  id: competition._id.toString(),
  name: competition.name || "",
  status: competition.status || "draft",
  startDate: dateInputValue(competition.startDate),
  endDate: dateInputValue(competition.endDate),
  displayPages: competition.displayPages?.length
    ? competition.displayPages
    : ["home", "product"],
  competitionType: competition.competitionType || "most_invites",
  entryEvent: competition.entryTriggerType || "friend_subscribes",
  entryCalculation: competition.entryRules?.calculation || "friend_entry",
  minimumReferrals: String(competition.entryRules?.minimumReferrals ?? "1"),
  rewardType: competition.reward?.type || "custom",
  rewardValue: String(competition.reward?.value ?? ""),
  manualReward: competition.reward?.description || "Free product bundle",
  expiryDays: String(competition.reward?.expiryDays ?? "30"),
  winnerCount: String(competition.winnerSettings?.winnerCount ?? "1"),
  showLeaderboard: competition.leaderboard?.enabled ?? true,
  leaderboardTop: String(competition.leaderboard?.top ?? "5"),
  participantDisplay:
    competition.leaderboard?.participantDisplay || "masked_email",
  showParticipants: competition.leaderboard?.showParticipants ?? true,
  showReferrals: competition.leaderboard?.showReferrals ?? true,
  showCountdown: competition.leaderboard?.showCountdown ?? true,
  tieHandling: competition.winnerSettings?.tieHandling || "earliest_joiner",
  randomPool: competition.winnerSettings?.randomPool || "min_one_referral",
  widgetTitle: competition.widgetDesign?.title || "Join the Share Challenge",
  widgetMessage:
    competition.widgetDesign?.description ||
    "Invite friends to subscribe. The top referrer wins a free product.",
  buttonText: competition.widgetDesign?.buttonText || "Join competition",
  backgroundColor: competition.widgetDesign?.backgroundColor || "#ffffff",
  textColor: competition.widgetDesign?.textColor || "#111827",
  buttonColor: competition.widgetDesign?.buttonColor || "#2563eb",
  borderRadius: String(competition.widgetDesign?.borderRadius ?? "8"),
  widgetPosition: competition.widgetDesign?.position || "inline",
});

const validatePositiveNumber = (errors, field, value, label, min = 0) => {
  const numberValue = asNumber(value);

  if (value === "" || Number.isNaN(numberValue) || numberValue < min) {
    errors[field] =
      min > 0
        ? `${label} must be at least ${min}.`
        : `${label} must be 0 or more.`;
  }
};

const validateRewardCompetition = (payload) => {
  const errors = {};

  if (!payload.name?.trim()) errors.name = "Enter a competition name.";
  if (!validStatuses.has(payload.status)) {
    errors.status = "Choose a competition status.";
  }

  if (
    !Array.isArray(payload.displayPages) ||
    payload.displayPages.length === 0 ||
    payload.displayPages.some((page) => !validDisplayPages.has(page))
  ) {
    errors.displayPages = "Choose at least one page for this competition.";
  }

  if (payload.status === "active") {
    if (!payload.startDate) {
      errors.startDate =
        "Choose a start date before making this competition active.";
    }
    if (!payload.endDate) {
      errors.endDate =
        "Choose an end date before making this competition active.";
    }
  } else if (payload.startDate || payload.endDate) {
    if (!payload.startDate) errors.startDate = "Choose a start date.";
    if (!payload.endDate) errors.endDate = "Choose an end date.";
  }

  if (
    payload.startDate &&
    payload.endDate &&
    payload.endDate <= payload.startDate
  ) {
    errors.endDate = "End date must be later than the start date.";
  }

  if (!validCompetitionTypes.has(payload.competitionType)) {
    errors.competitionType = "Choose how the winner is selected.";
  }
  if (!validEntryEvents.has(payload.entryEvent)) {
    errors.entryEvent = "Choose when the customer earns an entry.";
  }
  if (payload.entryEvent === "friend_orders") {
    errors.entryEvent =
      "First-order competitions can be added later. Use Friend subscribes for now.";
  }
  if (!validEntryCalculations.has(payload.entryCalculation)) {
    errors.entryCalculation = "Choose how entries are counted.";
  }

  validatePositiveNumber(
    errors,
    "minimumReferrals",
    payload.minimumReferrals,
    "Minimum referrals needed",
  );

  if (!validRewardTypes.has(payload.rewardType)) {
    errors.rewardType = "Choose a reward type.";
  }
  if (["percentage", "fixed"].includes(payload.rewardType)) {
    validatePositiveNumber(
      errors,
      "rewardValue",
      payload.rewardValue,
      "Reward value",
      1,
    );
  }
  if (payload.rewardType === "custom" && !payload.manualReward?.trim()) {
    errors.manualReward = "Enter a reward description.";
  }
  validatePositiveNumber(
    errors,
    "expiryDays",
    payload.expiryDays,
    "Reward expiry days",
    1,
  );
  validatePositiveNumber(
    errors,
    "winnerCount",
    payload.winnerCount,
    "Number of winners",
    1,
  );

  if (!["3", "5", "10"].includes(String(payload.leaderboardTop))) {
    errors.leaderboardTop = "Choose how many participants to show.";
  }
  if (!validParticipantDisplays.has(payload.participantDisplay)) {
    errors.participantDisplay = "Choose how participant names appear.";
  }
  if (!validTieHandling.has(payload.tieHandling)) {
    errors.tieHandling = "Choose what happens if there is a tie.";
  }
  if (!validRandomPools.has(payload.randomPool)) {
    errors.randomPool = "Choose who can be picked.";
  }

  if (!payload.widgetTitle?.trim()) {
    errors.widgetTitle = "Enter a widget title.";
  }
  if (!payload.widgetMessage?.trim()) {
    errors.widgetMessage = "Enter a widget description.";
  }
  if (!payload.buttonText?.trim()) {
    errors.buttonText = "Enter button text.";
  }
  if (!hexColorPattern.test(payload.backgroundColor)) {
    errors.backgroundColor = "Choose a valid background color.";
  }
  if (!hexColorPattern.test(payload.textColor)) {
    errors.textColor = "Choose a valid text color.";
  }
  if (!hexColorPattern.test(payload.buttonColor)) {
    errors.buttonColor = "Choose a valid button color.";
  }
  validatePositiveNumber(
    errors,
    "borderRadius",
    payload.borderRadius,
    "Corner radius",
  );
  if (asNumber(payload.borderRadius) > 24) {
    errors.borderRadius = "Corner radius must be between 0 and 24.";
  }
  if (!validWidgetPositions.has(payload.widgetPosition)) {
    errors.widgetPosition = "Choose a widget position.";
  }

  return errors;
};

export const action = async ({ request }) => {
  const shop = await getCurrentShop(request);
  const formData = await request.formData();

  let payload;
  try {
    payload = JSON.parse(formData.get("payload") || "{}");
  } catch {
    return {
      ok: false,
      errors: { form: "The request could not be read." },
      message: "The request could not be read.",
    };
  }

  const errors = validateRewardCompetition(payload);
  if (Object.keys(errors).length > 0) {
    return {
      ok: false,
      errors,
      message: "Please fix the highlighted fields.",
    };
  }

  const competitionData = {
    name: payload.name.trim(),
    status: payload.status,
    startDate: payload.startDate
      ? new Date(`${payload.startDate}T00:00:00.000Z`)
      : undefined,
    endDate: payload.endDate
      ? new Date(`${payload.endDate}T23:59:59.999Z`)
      : undefined,
    displayPages: payload.displayPages,
    competitionType: payload.competitionType,
    entryTriggerType: payload.entryEvent,
    entryRules: {
      calculation: payload.entryCalculation,
      minimumReferrals: asNumber(payload.minimumReferrals),
    },
    reward: {
      type: payload.rewardType,
      value: ["percentage", "fixed"].includes(payload.rewardType)
        ? asNumber(payload.rewardValue)
        : 0,
      rewardCurrencyCode: shop.currencyCode || shop.currency || "USD",
      description:
        payload.rewardType === "custom"
          ? payload.manualReward.trim()
          : rewardLabel(
              payload.rewardType,
              payload.rewardValue,
              "",
              shop.currencyCode || shop.currency || "USD",
            ),
      expiryDays: asNumber(payload.expiryDays),
    },
    leaderboard: {
      enabled: Boolean(payload.showLeaderboard),
      top: asNumber(payload.leaderboardTop),
      participantDisplay: payload.participantDisplay,
      showParticipants: Boolean(payload.showParticipants),
      showReferrals: Boolean(payload.showReferrals),
      showCountdown: Boolean(payload.showCountdown),
    },
    winnerSettings: {
      winnerCount: asNumber(payload.winnerCount),
      tieHandling: payload.tieHandling,
      randomPool: payload.randomPool,
    },
    widgetDesign: {
      title: payload.widgetTitle.trim(),
      description: payload.widgetMessage.trim(),
      buttonText: payload.buttonText.trim(),
      backgroundColor: payload.backgroundColor,
      textColor: payload.textColor,
      buttonColor: payload.buttonColor,
      borderRadius: asNumber(payload.borderRadius),
      position: payload.widgetPosition,
    },
  };

  let competition;
  try {
    if (payload.competitionId && isMongoId(payload.competitionId)) {
      competition = await RewardCompetition.findOneAndUpdate(
        {
          _id: payload.competitionId,
          shopDomain: shop.shopDomain,
        },
        competitionData,
        { new: true },
      );
    } else {
      competition = await RewardCompetition.create({
        ...competitionData,
        shopId: shop._id,
        shopDomain: shop.shopDomain,
      });
    }

    if (!competition) {
      return {
        ok: false,
        errors: { form: "The competition could not be found." },
        message: "The competition could not be found.",
      };
    }
  } catch {
    return {
      ok: false,
      errors: { form: "The competition could not be saved. Try again." },
      message: "The competition could not be saved. Try again.",
    };
  }

  return {
    ok: true,
    competitionId: competition._id.toString(),
    message: payload.competitionId
      ? "Reward competition updated."
      : "Reward competition saved.",
  };
};

export default function NewRewardCompetition() {
  const fetcher = useFetcher();
  const {
    competition: editingCompetition,
    loadError,
    shopSettings,
  } = useLoaderData();
  const navigate = useNavigate();
  const shopify = useAppBridge();
  const currencyCode = shopSettings?.currencyCode || "USD";
  const [name, setName] = useState(editingCompetition?.name || "");
  const [status, setStatus] = useState(editingCompetition?.status || "draft");
  const [startDate, setStartDate] = useState(
    editingCompetition?.startDate || "",
  );
  const [endDate, setEndDate] = useState(editingCompetition?.endDate || "");
  const [selectedPages, setSelectedPages] = useState(
    editingCompetition?.displayPages || ["home", "product"],
  );
  const [competitionType, setCompetitionType] = useState(
    editingCompetition?.competitionType || "most_invites",
  );
  const [entryEvent, setEntryEvent] = useState(
    editingCompetition?.entryEvent || "friend_subscribes",
  );
  const [entryCalculation, setEntryCalculation] = useState(
    editingCompetition?.entryCalculation || "friend_entry",
  );
  const [minimumReferrals, setMinimumReferrals] = useState(
    editingCompetition?.minimumReferrals || "1",
  );
  const [rewardType, setRewardType] = useState(
    editingCompetition?.rewardType || "custom",
  );
  const [rewardValue, setRewardValue] = useState(
    editingCompetition?.rewardValue || "",
  );
  const [manualReward, setManualReward] = useState(
    editingCompetition?.manualReward || "Free product bundle",
  );
  const [expiryDays, setExpiryDays] = useState(
    editingCompetition?.expiryDays || "30",
  );
  const [winnerCount, setWinnerCount] = useState(
    editingCompetition?.winnerCount || "1",
  );
  const [showLeaderboard, setShowLeaderboard] = useState(
    editingCompetition?.showLeaderboard ?? true,
  );
  const [leaderboardTop, setLeaderboardTop] = useState(
    editingCompetition?.leaderboardTop || "5",
  );
  const [participantDisplay, setParticipantDisplay] = useState(
    editingCompetition?.participantDisplay || "masked_email",
  );
  const [showParticipants, setShowParticipants] = useState(
    editingCompetition?.showParticipants ?? true,
  );
  const [showReferrals, setShowReferrals] = useState(
    editingCompetition?.showReferrals ?? true,
  );
  const [showCountdown, setShowCountdown] = useState(
    editingCompetition?.showCountdown ?? true,
  );
  const [tieHandling, setTieHandling] = useState(
    editingCompetition?.tieHandling || "earliest_joiner",
  );
  const [randomPool, setRandomPool] = useState(
    editingCompetition?.randomPool || "min_one_referral",
  );
  const [widgetTitle, setWidgetTitle] = useState(
    editingCompetition?.widgetTitle || "Join the Share Challenge",
  );
  const [widgetMessage, setWidgetMessage] = useState(
    editingCompetition?.widgetMessage ||
      "Invite friends to subscribe. The top referrer wins a free product.",
  );
  const [buttonText, setButtonText] = useState(
    editingCompetition?.buttonText || "Join competition",
  );
  const [backgroundColor, setBackgroundColor] = useState(
    editingCompetition?.backgroundColor || "#ffffff",
  );
  const [textColor, setTextColor] = useState(
    editingCompetition?.textColor || "#111827",
  );
  const [buttonColor, setButtonColor] = useState(
    editingCompetition?.buttonColor || "#2563eb",
  );
  const [borderRadius, setBorderRadius] = useState(
    editingCompetition?.borderRadius || "8",
  );
  const [widgetPosition, setWidgetPosition] = useState(
    editingCompetition?.widgetPosition || "inline",
  );
  const [clientErrors, setClientErrors] = useState({});

  const isSaving = fetcher.state !== "idle";
  const serverErrors = fetcher.data?.ok === false ? fetcher.data.errors : {};
  const errors = { ...serverErrors, ...clientErrors };

  const selectedPageLabels = useMemo(
    () =>
      displayPages
        .filter(([id]) => selectedPages.includes(id))
        .map(([, label]) => label)
        .join(", "),
    [selectedPages],
  );

  const togglePage = (pageId) => {
    setSelectedPages((currentPages) => {
      if (pageId === "all") {
        return currentPages.includes("all")
          ? []
          : displayPages.map(([id]) => id);
      }

      const withoutAll = currentPages.filter((page) => page !== "all");
      return withoutAll.includes(pageId)
        ? withoutAll.filter((page) => page !== pageId)
        : [...withoutAll, pageId];
    });
  };

  const updateStartDate = (value) => {
    setStartDate(value);
    if (endDate && value && endDate <= value) {
      setEndDate(addOneDay(value));
    }
  };

  const buildPayload = () => ({
    competitionId: editingCompetition?.id || "",
    name,
    status,
    startDate,
    endDate,
    displayPages: selectedPages,
    competitionType,
    entryEvent,
    entryCalculation,
    minimumReferrals,
    rewardType,
    rewardValue,
    manualReward,
    expiryDays,
    winnerCount,
    showLeaderboard,
    leaderboardTop,
    participantDisplay,
    showParticipants,
    showReferrals,
    showCountdown,
    tieHandling,
    randomPool,
    widgetTitle,
    widgetMessage,
    buttonText,
    backgroundColor,
    textColor,
    buttonColor,
    borderRadius,
    widgetPosition,
  });

  const fieldError = (field) =>
    errors?.[field] ? (
      <strong className="rewardloop-competition-field-error">
        {errors[field]}
      </strong>
    ) : null;

  const saveCompetition = () => {
    const payload = buildPayload();
    const validationErrors = validateRewardCompetition(payload);
    setClientErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      shopify.toast.show("Please fix the highlighted fields.", {
        isError: true,
      });
      return;
    }

    const formData = new FormData();
    formData.set("payload", JSON.stringify(payload));
    fetcher.submit(formData, { method: "post" });
  };

  useEffect(() => {
    if (!fetcher.data) return;

    if (fetcher.data.ok) {
      setClientErrors({});
      shopify.toast.show(fetcher.data.message || "Reward competition saved.");
      return;
    }

    shopify.toast.show(
      fetcher.data.message || "Could not save reward competition.",
      {
        isError: true,
      },
    );
  }, [fetcher.data, shopify]);

  useEffect(() => {
    if (loadError) {
      shopify.toast.show(loadError, { isError: true });
    }
  }, [loadError, shopify]);

  const rewardValueFieldLabel =
    rewardType === "fixed" ? `Reward value (${currencyCode})` : "Reward value";
  const visibleRewardValue = rewardLabel(
    rewardType,
    rewardValue,
    manualReward,
    currencyCode,
  );
  const saveButtonText =
    status === "active"
      ? "Save and activate"
      : status === "paused"
        ? "Save as paused"
        : status === "ended"
          ? "Save as ended"
          : "Save as draft";

  return (
    <s-page
      heading={
        editingCompetition
          ? "Edit reward competition"
          : "Create reward competition"
      }
    >
      <s-button
        disabled={isSaving}
        onClick={() => navigate("/app/reward-competitions")}
        slot="secondary-actions"
      >
        Back
      </s-button>
      <s-button
        disabled={isSaving}
        onClick={saveCompetition}
        slot="primary-action"
        variant="primary"
      >
        {isSaving ? "Saving..." : saveButtonText}
      </s-button>

      <s-section>
        <div className="rewardloop-competition-hero">
          <div>
            <s-text type="strong">Set up a share-to-win competition</s-text>
            <p>
              Choose how customers join, what they can win, and what message
              they see on your store.
            </p>
          </div>
          <div className="rewardloop-competition-actions">
            <button className="rewardloop-competition-button" type="button">
              Preview widget
            </button>
          </div>
        </div>
      </s-section>

      <s-section>
        <div className="rewardloop-competition-builder">
          <div className="rewardloop-competition-builder-main">
            <div className="rewardloop-competition-panel">
              <div className="rewardloop-competition-section">
                <div className="rewardloop-competition-section-heading">
                  <span className="rewardloop-competition-step-number">1</span>
                  <div>
                    <s-text type="strong">
                      Name and schedule your competition
                    </s-text>
                    <p>
                      Give this competition a name and choose when it should
                      start and end.
                    </p>
                  </div>
                </div>

                <div className="rewardloop-competition-form-grid">
                  <label
                    className={`rewardloop-competition-field ${
                      errors.name ? "rewardloop-competition-field-invalid" : ""
                    }`}
                  >
                    <span>Competition name</span>
                    <input
                      onChange={(event) => setName(event.target.value)}
                      placeholder="Example: May Share Challenge"
                      value={name}
                    />
                    <small>
                      Only you can see this name. Customers will not see it.
                    </small>
                    {fieldError("name")}
                  </label>
                  <label
                    className={`rewardloop-competition-field ${
                      errors.status
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Competition status</span>
                    <select
                      onChange={(event) => setStatus(event.target.value)}
                      value={status}
                    >
                      <option value="draft">Draft</option>
                      <option value="active">Active</option>
                      <option value="paused">Paused</option>
                      <option value="ended">Ended</option>
                    </select>
                    <small>
                      Use Draft while setting up. Choose Active when you are
                      ready to show it on your store.
                    </small>
                    {fieldError("status")}
                  </label>
                  <label
                    className={`rewardloop-competition-field ${
                      errors.startDate
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Start date</span>
                    <input
                      onChange={(event) => updateStartDate(event.target.value)}
                      type="date"
                      value={startDate}
                    />
                    {fieldError("startDate")}
                  </label>
                  <label
                    className={`rewardloop-competition-field ${
                      errors.endDate
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>End date</span>
                    <input
                      min={addOneDay(startDate)}
                      onChange={(event) => setEndDate(event.target.value)}
                      type="date"
                      value={endDate}
                    />
                    {fieldError("endDate")}
                  </label>
                </div>

                <div className="rewardloop-competition-checkbox-grid">
                  {displayPages.map(([id, label, help]) => (
                    <label
                      aria-label={label}
                      className={`rewardloop-competition-checkbox ${
                        selectedPages.includes(id)
                          ? "rewardloop-competition-checkbox-selected"
                          : ""
                      }`}
                      htmlFor={`competition-page-${id}`}
                      key={id}
                    >
                      <input
                        checked={selectedPages.includes(id)}
                        id={`competition-page-${id}`}
                        onChange={() => togglePage(id)}
                        type="checkbox"
                      />
                      <span>
                        <strong>{label}</strong>
                        <small>{help}</small>
                      </span>
                    </label>
                  ))}
                </div>
                {fieldError("displayPages")}
              </div>
            </div>

            <div className="rewardloop-competition-panel">
              <div className="rewardloop-competition-section">
                <div className="rewardloop-competition-section-heading">
                  <span className="rewardloop-competition-step-number">2</span>
                  <div>
                    <s-text type="strong">
                      Choose how the winner is selected
                    </s-text>
                    <p>
                      Choose whether the customer with the most referrals wins,
                      or a winner is picked randomly.
                    </p>
                  </div>
                </div>

                <div className="rewardloop-competition-choice-grid">
                  <label
                    className={`rewardloop-competition-choice ${
                      competitionType === "most_invites"
                        ? "rewardloop-competition-choice-selected"
                        : ""
                    }`}
                  >
                    <input
                      checked={competitionType === "most_invites"}
                      name="competitionType"
                      onChange={() => setCompetitionType("most_invites")}
                      type="radio"
                    />
                    <strong>Most referrals wins</strong>
                    <small>
                      The customer who brings the most valid friend signups
                      wins.
                    </small>
                  </label>
                  <label
                    className={`rewardloop-competition-choice ${
                      competitionType === "random_winner"
                        ? "rewardloop-competition-choice-selected"
                        : ""
                    }`}
                  >
                    <input
                      checked={competitionType === "random_winner"}
                      name="competitionType"
                      onChange={() => setCompetitionType("random_winner")}
                      type="radio"
                    />
                    <strong>Pick a random winner</strong>
                    <small>
                      After the competition ends, randomly choose a winner from
                      the customers who joined.
                    </small>
                  </label>
                </div>
                {fieldError("competitionType")}
              </div>
            </div>

            <div className="rewardloop-competition-panel">
              <div className="rewardloop-competition-section">
                <div className="rewardloop-competition-section-heading">
                  <span className="rewardloop-competition-step-number">3</span>
                  <div>
                    <s-text type="strong">
                      Choose how customers earn entries
                    </s-text>
                    <p>
                      Choose what a friend must do before the customer gets an
                      entry.
                    </p>
                  </div>
                </div>

                <div className="rewardloop-competition-form-grid">
                  <label
                    className={`rewardloop-competition-field ${
                      errors.entryEvent
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Entry is earned when</span>
                    <select
                      onChange={(event) => setEntryEvent(event.target.value)}
                      value={entryEvent}
                    >
                      <option value="friend_subscribes">
                        Friend subscribes
                      </option>
                      <option value="friend_orders">
                        Friend places first order
                      </option>
                    </select>
                    {entryEvent === "friend_orders" ? (
                      <small>
                        Coming later. The reward unlocks after the friend makes
                        their first purchase.
                      </small>
                    ) : null}
                    {fieldError("entryEvent")}
                  </label>
                  <label
                    className={`rewardloop-competition-field ${
                      errors.entryCalculation
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>How entries are counted</span>
                    <select
                      onChange={(event) =>
                        setEntryCalculation(event.target.value)
                      }
                      value={entryCalculation}
                    >
                      <option value="friend_entry">
                        1 friend signup = 1 entry
                      </option>
                      <option value="participant_entry">
                        1 customer = 1 entry
                      </option>
                    </select>
                    {fieldError("entryCalculation")}
                  </label>
                  <label
                    className={`rewardloop-competition-field ${
                      errors.minimumReferrals
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Minimum referrals needed</span>
                    <input
                      min="0"
                      onChange={(event) =>
                        setMinimumReferrals(event.target.value)
                      }
                      type="number"
                      value={minimumReferrals}
                    />
                    <small>
                      Enter 0 if every customer can be included after joining.
                    </small>
                    {fieldError("minimumReferrals")}
                  </label>
                </div>
              </div>
            </div>

            <div className="rewardloop-competition-panel">
              <div className="rewardloop-competition-section">
                <div className="rewardloop-competition-section-heading">
                  <span className="rewardloop-competition-step-number">4</span>
                  <div>
                    <s-text type="strong">Set the winner reward</s-text>
                    <p>
                      Choose what the winner receives. For free products or
                      bundles, use a custom reward.
                    </p>
                  </div>
                </div>

                <div className="rewardloop-competition-form-grid">
                  <label
                    className={`rewardloop-competition-field ${
                      errors.rewardType
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Reward type</span>
                    <select
                      onChange={(event) => setRewardType(event.target.value)}
                      value={rewardType}
                    >
                      <option value="percentage">Percentage discount</option>
                      <option value="fixed">Fixed amount discount</option>
                      <option value="free_shipping">Free shipping</option>
                      <option value="custom">
                        Free product or custom reward
                      </option>
                    </select>
                    {fieldError("rewardType")}
                  </label>
                  <label
                    className={`rewardloop-competition-field ${
                      errors.rewardValue
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>{rewardValueFieldLabel}</span>
                    <input
                      disabled={rewardType === "free_shipping"}
                      onChange={(event) => setRewardValue(event.target.value)}
                      placeholder="Example: 20"
                      value={rewardValue}
                    />
                    <small>
                      {rewardType === "free_shipping"
                        ? "No value is needed for free shipping."
                        : rewardType === "fixed"
                          ? `This amount uses your store currency. Example: 10 means ${formatMoney(
                              10,
                              currencyCode,
                            )} off.`
                          : "Use this only for discount rewards, like 20% off."}
                    </small>
                    {fieldError("rewardValue")}
                  </label>
                  <label
                    className={`rewardloop-competition-field rewardloop-competition-wide ${
                      errors.manualReward
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Reward description</span>
                    <input
                      disabled={rewardType !== "custom"}
                      onChange={(event) => setManualReward(event.target.value)}
                      placeholder="Example: Free product bundle"
                      value={manualReward}
                    />
                    {fieldError("manualReward")}
                  </label>
                  <label
                    className={`rewardloop-competition-field ${
                      errors.expiryDays
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Reward expires after</span>
                    <input
                      min="1"
                      onChange={(event) => setExpiryDays(event.target.value)}
                      type="number"
                      value={expiryDays}
                    />
                    {fieldError("expiryDays")}
                  </label>
                  <label
                    className={`rewardloop-competition-field ${
                      errors.winnerCount
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Number of winners</span>
                    <input
                      min="1"
                      onChange={(event) => setWinnerCount(event.target.value)}
                      type="number"
                      value={winnerCount}
                    />
                    {fieldError("winnerCount")}
                  </label>
                </div>
              </div>
            </div>

            <div className="rewardloop-competition-panel">
              <div className="rewardloop-competition-section">
                <div className="rewardloop-competition-section-heading">
                  <span className="rewardloop-competition-step-number">5</span>
                  <div>
                    <s-text type="strong">Set leaderboard display</s-text>
                    <p>
                      Show competition results without revealing private
                      customer information.
                    </p>
                  </div>
                </div>

                <div className="rewardloop-competition-form-grid">
                  <label className="rewardloop-competition-field">
                    <span>Show leaderboard</span>
                    <select
                      onChange={(event) =>
                        setShowLeaderboard(event.target.value === "yes")
                      }
                      value={showLeaderboard ? "yes" : "no"}
                    >
                      <option value="yes">Yes, show leaderboard</option>
                      <option value="no">No, hide leaderboard</option>
                    </select>
                  </label>
                  <label
                    className={`rewardloop-competition-field ${
                      errors.leaderboardTop
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Show top participants</span>
                    <select
                      onChange={(event) =>
                        setLeaderboardTop(event.target.value)
                      }
                      value={leaderboardTop}
                    >
                      <option value="3">Top 3</option>
                      <option value="5">Top 5</option>
                      <option value="10">Top 10</option>
                    </select>
                    {fieldError("leaderboardTop")}
                  </label>
                  <label
                    className={`rewardloop-competition-field ${
                      errors.participantDisplay
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Show participant names as</span>
                    <select
                      onChange={(event) =>
                        setParticipantDisplay(event.target.value)
                      }
                      value={participantDisplay}
                    >
                      <option value="masked_email">Masked email</option>
                      <option value="first_name">First name only</option>
                      <option value="anonymous">Anonymous</option>
                    </select>
                    {fieldError("participantDisplay")}
                  </label>
                </div>

                <div className="rewardloop-competition-checkbox-grid">
                  {[
                    [
                      "participants",
                      "Show total participants",
                      "Display the total number of customers who joined.",
                      showParticipants,
                      setShowParticipants,
                    ],
                    [
                      "referrals",
                      "Show total referrals",
                      "Display the total number of valid friend signups.",
                      showReferrals,
                      setShowReferrals,
                    ],
                    [
                      "countdown",
                      "Show countdown timer",
                      "Show how much time is left before the competition ends.",
                      showCountdown,
                      setShowCountdown,
                    ],
                  ].map(([id, label, help, checked, setter]) => (
                    <label
                      aria-label={label}
                      className={`rewardloop-competition-checkbox ${
                        checked
                          ? "rewardloop-competition-checkbox-selected"
                          : ""
                      }`}
                      htmlFor={`leaderboard-${id}`}
                      key={id}
                    >
                      <input
                        checked={checked}
                        id={`leaderboard-${id}`}
                        onChange={() => setter((current) => !current)}
                        type="checkbox"
                      />
                      <span>
                        <strong>{label}</strong>
                        <small>{help}</small>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="rewardloop-competition-panel">
              <div className="rewardloop-competition-section">
                <div className="rewardloop-competition-section-heading">
                  <span className="rewardloop-competition-step-number">6</span>
                  <div>
                    <s-text type="strong">Choose winner settings</s-text>
                    <p>Decide who can win when the competition ends.</p>
                  </div>
                </div>

                <div className="rewardloop-competition-form-grid">
                  {competitionType === "most_invites" ? (
                    <label
                      className={`rewardloop-competition-field ${
                        errors.tieHandling
                          ? "rewardloop-competition-field-invalid"
                          : ""
                      }`}
                    >
                      <span>If there is a tie</span>
                      <select
                        onChange={(event) => setTieHandling(event.target.value)}
                        value={tieHandling}
                      >
                        <option value="earliest_joiner">
                          Customer who joined first wins
                        </option>
                        <option value="random_tied">
                          Pick randomly between tied customers
                        </option>
                      </select>
                      <small>
                        Winner rule: The customer with the most valid referrals
                        wins.
                      </small>
                      {fieldError("tieHandling")}
                    </label>
                  ) : (
                    <label
                      className={`rewardloop-competition-field ${
                        errors.randomPool
                          ? "rewardloop-competition-field-invalid"
                          : ""
                      }`}
                    >
                      <span>Who can be picked?</span>
                      <select
                        onChange={(event) => setRandomPool(event.target.value)}
                        value={randomPool}
                      >
                        <option value="all">All customers who joined</option>
                        <option value="min_one_referral">
                          Customers with at least 1 valid referral
                        </option>
                        <option value="weighted">
                          More referrals = more chances to win
                        </option>
                      </select>
                      {fieldError("randomPool")}
                    </label>
                  )}
                </div>
              </div>
            </div>

            <div className="rewardloop-competition-panel">
              <div className="rewardloop-competition-section">
                <div className="rewardloop-competition-section-heading">
                  <span className="rewardloop-competition-step-number">7</span>
                  <div>
                    <s-text type="strong">
                      Write the message customers will see
                    </s-text>
                    <p>
                      This message appears on your store before customers join
                      the competition.
                    </p>
                  </div>
                </div>

                <div className="rewardloop-competition-form-grid">
                  <label
                    className={`rewardloop-competition-field ${
                      errors.widgetTitle
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Widget title</span>
                    <input
                      onChange={(event) => setWidgetTitle(event.target.value)}
                      value={widgetTitle}
                    />
                    {fieldError("widgetTitle")}
                  </label>
                  <label
                    className={`rewardloop-competition-field ${
                      errors.buttonText
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Button text</span>
                    <input
                      onChange={(event) => setButtonText(event.target.value)}
                      value={buttonText}
                    />
                    {fieldError("buttonText")}
                  </label>
                  <label
                    className={`rewardloop-competition-field rewardloop-competition-wide ${
                      errors.widgetMessage
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Widget description</span>
                    <textarea
                      onChange={(event) => setWidgetMessage(event.target.value)}
                      rows="3"
                      value={widgetMessage}
                    />
                    {fieldError("widgetMessage")}
                  </label>
                  <label
                    className={`rewardloop-competition-field ${
                      errors.backgroundColor
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Widget background color</span>
                    <input
                      onChange={(event) =>
                        setBackgroundColor(event.target.value)
                      }
                      type="color"
                      value={backgroundColor}
                    />
                    {fieldError("backgroundColor")}
                  </label>
                  <label
                    className={`rewardloop-competition-field ${
                      errors.textColor
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Widget text color</span>
                    <input
                      onChange={(event) => setTextColor(event.target.value)}
                      type="color"
                      value={textColor}
                    />
                    {fieldError("textColor")}
                  </label>
                  <label
                    className={`rewardloop-competition-field ${
                      errors.buttonColor
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Widget button color</span>
                    <input
                      onChange={(event) => setButtonColor(event.target.value)}
                      type="color"
                      value={buttonColor}
                    />
                    {fieldError("buttonColor")}
                  </label>
                  <label
                    className={`rewardloop-competition-field ${
                      errors.borderRadius
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Corner radius</span>
                    <input
                      max="24"
                      min="0"
                      onChange={(event) => setBorderRadius(event.target.value)}
                      type="number"
                      value={borderRadius}
                    />
                    {fieldError("borderRadius")}
                  </label>
                  <label
                    className={`rewardloop-competition-field ${
                      errors.widgetPosition
                        ? "rewardloop-competition-field-invalid"
                        : ""
                    }`}
                  >
                    <span>Widget position</span>
                    <select
                      onChange={(event) =>
                        setWidgetPosition(event.target.value)
                      }
                      value={widgetPosition}
                    >
                      <option value="inline">Inline block</option>
                      <option value="bar">Floating bottom bar</option>
                      <option value="popup">Popup modal</option>
                    </select>
                    {fieldError("widgetPosition")}
                  </label>
                </div>
              </div>
            </div>
          </div>

          <aside className="rewardloop-competition-side">
            <div className="rewardloop-competition-side-card">
              <s-text type="strong">Live widget preview</s-text>
              <div
                className="rewardloop-competition-preview"
                style={{
                  backgroundColor,
                  borderRadius: `${borderRadius || 0}px`,
                  color: textColor,
                }}
              >
                <strong>{widgetTitle || "Competition title"}</strong>
                <p style={{ color: textColor }}>
                  {widgetMessage || "Competition message appears here."}
                </p>
                <input placeholder="Enter your email" />
                <button
                  style={{
                    backgroundColor: buttonColor,
                    borderRadius: `${Math.max(Number(borderRadius) - 2, 0)}px`,
                  }}
                >
                  {buttonText || "Join"}
                </button>
              </div>
            </div>

            <div className="rewardloop-competition-side-card">
              <s-text type="strong">Competition summary</s-text>
              <dl className="rewardloop-competition-summary-list">
                <div>
                  <dt>Shows on</dt>
                  <dd>{selectedPageLabels || "None selected"}</dd>
                </div>
                <div>
                  <dt>Winner type</dt>
                  <dd>
                    {competitionType === "most_invites"
                      ? "Most referrals wins"
                      : "Random winner"}
                  </dd>
                </div>
                <div>
                  <dt>Entry is earned when</dt>
                  <dd>
                    {entryEvent === "friend_subscribes"
                      ? "Friend subscribes"
                      : "Friend places first order"}
                  </dd>
                </div>
                <div>
                  <dt>Winner reward</dt>
                  <dd>{visibleRewardValue}</dd>
                </div>
                <div>
                  <dt>Number of winners</dt>
                  <dd>{winnerCount}</dd>
                </div>
                <div>
                  <dt>Leaderboard</dt>
                  <dd>
                    {showLeaderboard ? `Top ${leaderboardTop}` : "Hidden"}
                  </dd>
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
