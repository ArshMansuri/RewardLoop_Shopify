import { useEffect, useMemo, useState } from "react";
import { useFetcher, useLoaderData, useNavigate } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import ReferralDiscountCampaign from "../models/ReferralDiscountCampaign.server";
import { getCurrentShop } from "../utils/getCurrentShop.server";
import { formatMoney, rewardValueLabel } from "../utils/currency";
import referralDiscountsStyles from "../styles/referral-discounts.css?url";

export const links = () => [
  { rel: "stylesheet", href: referralDiscountsStyles },
];

const validStatuses = new Set(["draft", "active", "paused"]);
const validDiscountTypes = new Set(["referrer_only", "both_people"]);
const validRewardTypes = new Set(["percentage", "fixed", "free_shipping"]);
const validRepeatModes = new Set(["no", "store", "cooldown", "unlimited"]);
const validWidgetPositions = new Set(["inline", "bar", "popup"]);
const hexColorPattern = /^#[0-9A-Fa-f]{6}$/;

const displayPageOptions = [
  {
    id: "home",
    label: "Home page",
    description: "Show the offer to visitors when they enter your store.",
  },
  {
    id: "product",
    label: "Product pages",
    description: "Show the offer while customers are viewing products.",
  },
  {
    id: "collection",
    label: "Collection pages",
    description: "Show the offer while customers browse product collections.",
  },
  {
    id: "cart",
    label: "Cart page",
    description: "Show the offer before customers go to checkout.",
  },
  {
    id: "all",
    label: "All pages",
    description: "Show the offer across the whole store.",
  },
];

const isMongoId = (value) => /^[0-9a-fA-F]{24}$/.test(value || "");

const dateInputValue = (dateValue) =>
  dateValue ? new Date(dateValue).toISOString().slice(0, 10) : "";

const campaignToFormData = (campaign) => ({
  id: campaign._id.toString(),
  name: campaign.name || "",
  status: campaign.status || "draft",
  discountType: campaign.discountType || "both_people",
  displayPages: campaign.displayPages?.length
    ? campaign.displayPages
    : ["home", "product"],
  startDate: dateInputValue(campaign.startDate),
  endDate: dateInputValue(campaign.endDate),
  referrerReward: {
    type: campaign.referrerReward?.type || "percentage",
    value: String(campaign.referrerReward?.value ?? "15"),
    minimumOrderValue: String(
      campaign.referrerReward?.minimumOrderValue ?? "0",
    ),
    expiryDays: String(campaign.referrerReward?.expiryDays ?? "30"),
  },
  friendReward: {
    type: campaign.friendReward?.type || "percentage",
    value: String(campaign.friendReward?.value ?? "10"),
    minimumOrderValue: String(campaign.friendReward?.minimumOrderValue ?? "0"),
    expiryDays: String(campaign.friendReward?.expiryDays ?? "30"),
  },
  repeatRules: {
    mode: campaign.repeatRules?.mode || "no",
    cooldownDays: String(campaign.repeatRules?.cooldownDays ?? "30"),
    maxRewards: String(campaign.repeatRules?.maxRewards ?? "1"),
  },
  abuseProtection: {
    blockSelfReferral: campaign.abuseProtection?.blockSelfReferral ?? true,
    limitRewardsPerCustomer:
      campaign.abuseProtection?.limitRewardsPerCustomer ?? true,
    countFriendEmailOnce:
      campaign.abuseProtection?.countFriendEmailOnce ?? true,
    oneFriendPerCustomer:
      campaign.abuseProtection?.oneFriendPerCustomer ?? true,
  },
  widgetDesign: {
    title: campaign.widgetDesign?.title || "Give 10%, Get 15%",
    description:
      campaign.widgetDesign?.description ||
      "Share your link with a friend. When they subscribe, they get 10% off and you get 15% off.",
    buttonText: campaign.widgetDesign?.buttonText || "Join & Get Link",
    successMessage:
      campaign.widgetDesign?.successMessage || "Your referral link is ready.",
    backgroundColor: campaign.widgetDesign?.backgroundColor || "#ffffff",
    textColor: campaign.widgetDesign?.textColor || "#111827",
    buttonColor: campaign.widgetDesign?.buttonColor || "#2563eb",
    borderRadius: String(campaign.widgetDesign?.borderRadius ?? "8"),
    position: campaign.widgetDesign?.position || "inline",
  },
});

export const loader = async ({ request }) => {
  await authenticate.admin(request);

  const url = new URL(request.url);
  const editId = url.searchParams.get("edit");
  const shop = await getCurrentShop(request);
  const shopSettings = {
    currencyCode: shop.currencyCode || shop.currency || "USD",
    currencySymbol: shop.currencySymbol || "$",
    moneyFormat: shop.moneyFormat || "${{amount}}",
  };

  if (!editId || !isMongoId(editId)) {
    return { campaign: null, shopSettings };
  }

  const campaign = await ReferralDiscountCampaign.findOne({
    _id: editId,
    shopDomain: shop.shopDomain,
  }).lean();

  return {
    campaign: campaign ? campaignToFormData(campaign) : null,
    shopSettings,
  };
};

const addOneDay = (dateValue) => {
  if (!dateValue) return "";

  const date = new Date(`${dateValue}T00:00:00`);
  date.setDate(date.getDate() + 1);
  return date.toISOString().slice(0, 10);
};

const rewardLabel = (type, value, currencyCode = "USD") =>
  rewardValueLabel(type, value, currencyCode);

const asNumber = (value) => Number(value);

const validatePositiveNumber = (errors, field, value, label, min = 0) => {
  const numberValue = asNumber(value);

  if (value === "" || Number.isNaN(numberValue) || numberValue < min) {
    errors[field] =
      min > 0
        ? `${label} must be at least ${min}.`
        : `${label} must be 0 or more.`;
  }
};

const validateReward = (errors, prefix, reward, label) => {
  if (!validRewardTypes.has(reward.type)) {
    errors[`${prefix}RewardType`] = `Choose a ${label.toLowerCase()} type.`;
  }

  if (reward.type !== "free_shipping") {
    validatePositiveNumber(
      errors,
      `${prefix}RewardValue`,
      reward.value,
      `${label} value`,
      1,
    );
  }

  validatePositiveNumber(
    errors,
    `${prefix}MinimumOrderValue`,
    reward.minimumOrderValue,
    `${label} minimum order amount`,
  );
  validatePositiveNumber(
    errors,
    `${prefix}ExpiryDays`,
    reward.expiryDays,
    `${label} expiry days`,
    1,
  );
};

const validateReferralOffer = (payload) => {
  const errors = {};

  if (!payload.name?.trim()) errors.name = "Enter an offer name.";
  if (!validStatuses.has(payload.status))
    errors.status = "Choose an offer status.";
  if (!validDiscountTypes.has(payload.discountType)) {
    errors.discountType = "Choose who gets the reward.";
  }
  if (
    !Array.isArray(payload.displayPages) ||
    payload.displayPages.length === 0
  ) {
    errors.displayPages = "Choose at least one page where the offer appears.";
  }

  if (payload.status === "active") {
    if (!payload.startDate)
      errors.startDate = "Choose a start date before making this offer active.";
    if (!payload.endDate)
      errors.endDate = "Choose an end date before making this offer active.";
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

  validateReward(errors, "referrer", payload.referrerReward, "Customer reward");

  if (payload.discountType === "both_people") {
    validateReward(errors, "friend", payload.friendReward, "Friend reward");
  }

  if (!validRepeatModes.has(payload.repeatRules.mode)) {
    errors.repeatMode = "Choose if customers can earn again.";
  }
  if (payload.repeatRules.mode === "cooldown") {
    validatePositiveNumber(
      errors,
      "cooldownDays",
      payload.repeatRules.cooldownDays,
      "Wait time before another reward",
      1,
    );
  }
  if (["cooldown", "unlimited"].includes(payload.repeatRules.mode)) {
    validatePositiveNumber(
      errors,
      "maxRewards",
      payload.repeatRules.maxRewards,
      "Maximum rewards per customer",
      1,
    );
  }

  if (!payload.widgetDesign.title?.trim()) {
    errors.widgetTitle = "Enter a widget title.";
  }
  if (!payload.widgetDesign.description?.trim()) {
    errors.widgetSubtitle = "Enter a widget description.";
  }
  if (!payload.widgetDesign.buttonText?.trim()) {
    errors.buttonText = "Enter button text.";
  }
  if (!payload.widgetDesign.successMessage?.trim()) {
    errors.successMessage = "Enter the message shown after joining.";
  }
  if (!hexColorPattern.test(payload.widgetDesign.backgroundColor)) {
    errors.backgroundColor = "Choose a valid background color.";
  }
  if (!hexColorPattern.test(payload.widgetDesign.textColor)) {
    errors.textColor = "Choose a valid text color.";
  }
  if (!hexColorPattern.test(payload.widgetDesign.buttonColor)) {
    errors.buttonColor = "Choose a valid button color.";
  }
  validatePositiveNumber(
    errors,
    "borderRadius",
    payload.widgetDesign.borderRadius,
    "Corner radius",
  );
  if (
    asNumber(payload.widgetDesign.borderRadius) > 24 ||
    !validWidgetPositions.has(payload.widgetDesign.position)
  ) {
    errors.borderRadius = "Corner radius must be between 0 and 24.";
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

  const errors = validateReferralOffer(payload);
  if (Object.keys(errors).length > 0) {
    return {
      ok: false,
      errors,
      message: "Please fix the highlighted fields.",
    };
  }

  const campaignData = {
    name: payload.name.trim(),
    status: payload.status,
    startDate: payload.startDate
      ? new Date(`${payload.startDate}T00:00:00.000Z`)
      : undefined,
    endDate: payload.endDate
      ? new Date(`${payload.endDate}T23:59:59.999Z`)
      : undefined,
    displayPages: payload.displayPages,
    discountType: payload.discountType,
    triggerType: "friend_subscribes",
    referrerReward: {
      type: payload.referrerReward.type,
      value:
        payload.referrerReward.type === "free_shipping"
          ? 0
          : asNumber(payload.referrerReward.value),
      rewardCurrencyCode: shop.currencyCode || shop.currency || "USD",
      minimumOrderValue: asNumber(payload.referrerReward.minimumOrderValue),
      expiryDays: asNumber(payload.referrerReward.expiryDays),
    },
    friendReward:
      payload.discountType === "both_people"
        ? {
            enabled: true,
            type: payload.friendReward.type,
            value:
              payload.friendReward.type === "free_shipping"
                ? 0
                : asNumber(payload.friendReward.value),
            rewardCurrencyCode: shop.currencyCode || shop.currency || "USD",
            minimumOrderValue: asNumber(payload.friendReward.minimumOrderValue),
            expiryDays: asNumber(payload.friendReward.expiryDays),
          }
        : {
            enabled: false,
            rewardCurrencyCode: shop.currencyCode || shop.currency || "USD",
          },
    repeatRules: {
      mode: payload.repeatRules.mode,
      cooldownDays:
        payload.repeatRules.mode === "cooldown"
          ? asNumber(payload.repeatRules.cooldownDays)
          : null,
      maxRewards: ["cooldown", "unlimited"].includes(payload.repeatRules.mode)
        ? asNumber(payload.repeatRules.maxRewards)
        : 1,
    },
    abuseProtection: payload.abuseProtection,
    widgetDesign: {
      title: payload.widgetDesign.title.trim(),
      description: payload.widgetDesign.description.trim(),
      buttonText: payload.widgetDesign.buttonText.trim(),
      successMessage: payload.widgetDesign.successMessage.trim(),
      backgroundColor: payload.widgetDesign.backgroundColor,
      textColor: payload.widgetDesign.textColor,
      buttonColor: payload.widgetDesign.buttonColor,
      borderRadius: asNumber(payload.widgetDesign.borderRadius),
      position: payload.widgetDesign.position,
    },
  };

  let campaign;
  try {
    if (payload.campaignId && isMongoId(payload.campaignId)) {
      campaign = await ReferralDiscountCampaign.findOneAndUpdate(
        {
          _id: payload.campaignId,
          shopDomain: shop.shopDomain,
        },
        campaignData,
        { new: true },
      );
    } else {
      campaign = await ReferralDiscountCampaign.create({
        ...campaignData,
        shopId: shop._id,
        shopDomain: shop.shopDomain,
      });
    }

    if (!campaign) {
      return {
        ok: false,
        errors: { form: "The offer could not be found." },
        message: "The offer could not be found.",
      };
    }
  } catch {
    return {
      ok: false,
      errors: { form: "The offer could not be saved. Try again." },
      message: "The offer could not be saved. Try again.",
    };
  }

  return {
    ok: true,
    campaignId: campaign._id.toString(),
    message: payload.campaignId
      ? "Referral offer updated."
      : "Referral offer saved.",
  };
};

const protectionOptions = [
  {
    key: "blockSelfReferral",
    label: "Block self-referrals",
    help: "Do not count it if the customer refers themselves.",
  },
  {
    key: "limitRewardsPerCustomer",
    label: "Limit rewards per customer",
    help: "Stop one customer from earning extra rewards unless you allow repeat rewards.",
  },
  {
    key: "countFriendEmailOnce",
    label: "Count each friend email once",
    help: "The same friend email cannot unlock multiple rewards.",
  },
  {
    key: "oneFriendPerCustomer",
    label: "One friend can help only one customer",
    help: "The same friend cannot count for multiple customers in this offer.",
  },
];

export default function NewReferralDiscount() {
  const fetcher = useFetcher();
  const { campaign: editingCampaign, shopSettings } = useLoaderData();
  const navigate = useNavigate();
  const shopify = useAppBridge();
  const currencyCode = shopSettings?.currencyCode || "USD";
  const [name, setName] = useState(editingCampaign?.name || "");
  const [status, setStatus] = useState(editingCampaign?.status || "draft");
  const [discountType, setDiscountType] = useState(
    editingCampaign?.discountType || "both_people",
  );
  const [selectedPages, setSelectedPages] = useState(
    editingCampaign?.displayPages || ["home", "product"],
  );
  const [startDate, setStartDate] = useState(editingCampaign?.startDate || "");
  const [endDate, setEndDate] = useState(editingCampaign?.endDate || "");
  const [referrerRewardType, setReferrerRewardType] = useState(
    editingCampaign?.referrerReward.type || "percentage",
  );
  const [referrerRewardValue, setReferrerRewardValue] = useState(
    editingCampaign?.referrerReward.value || "15",
  );
  const [referrerMinimumOrderValue, setReferrerMinimumOrderValue] = useState(
    editingCampaign?.referrerReward.minimumOrderValue || "0",
  );
  const [referrerExpiryDays, setReferrerExpiryDays] = useState(
    editingCampaign?.referrerReward.expiryDays || "30",
  );
  const [friendRewardType, setFriendRewardType] = useState(
    editingCampaign?.friendReward.type || "percentage",
  );
  const [friendRewardValue, setFriendRewardValue] = useState(
    editingCampaign?.friendReward.value || "10",
  );
  const [friendMinimumOrderValue, setFriendMinimumOrderValue] = useState(
    editingCampaign?.friendReward.minimumOrderValue || "0",
  );
  const [friendExpiryDays, setFriendExpiryDays] = useState(
    editingCampaign?.friendReward.expiryDays || "30",
  );
  const [repeatMode, setRepeatMode] = useState(
    editingCampaign?.repeatRules.mode || "no",
  );
  const [cooldownDays, setCooldownDays] = useState(
    editingCampaign?.repeatRules.cooldownDays || "30",
  );
  const [maxRewards, setMaxRewards] = useState(
    editingCampaign?.repeatRules.maxRewards || "1",
  );
  const [abuseProtection, setAbuseProtection] = useState({
    blockSelfReferral:
      editingCampaign?.abuseProtection.blockSelfReferral ?? true,
    limitRewardsPerCustomer:
      editingCampaign?.abuseProtection.limitRewardsPerCustomer ?? true,
    countFriendEmailOnce:
      editingCampaign?.abuseProtection.countFriendEmailOnce ?? true,
    oneFriendPerCustomer:
      editingCampaign?.abuseProtection.oneFriendPerCustomer ?? true,
  });
  const [widgetTitle, setWidgetTitle] = useState(
    editingCampaign?.widgetDesign.title || "Give 10%, Get 15%",
  );
  const [widgetSubtitle, setWidgetSubtitle] = useState(
    editingCampaign?.widgetDesign.description ||
      "Share your link with a friend. When they subscribe, they get 10% off and you get 15% off.",
  );
  const [buttonText, setButtonText] = useState(
    editingCampaign?.widgetDesign.buttonText || "Join & Get Link",
  );
  const [successMessage, setSuccessMessage] = useState(
    editingCampaign?.widgetDesign.successMessage ||
      "Your referral link is ready.",
  );
  const [backgroundColor, setBackgroundColor] = useState(
    editingCampaign?.widgetDesign.backgroundColor || "#ffffff",
  );
  const [textColor, setTextColor] = useState(
    editingCampaign?.widgetDesign.textColor || "#111827",
  );
  const [buttonColor, setButtonColor] = useState(
    editingCampaign?.widgetDesign.buttonColor || "#2563eb",
  );
  const [borderRadius, setBorderRadius] = useState(
    editingCampaign?.widgetDesign.borderRadius || "8",
  );
  const [widgetPosition, setWidgetPosition] = useState(
    editingCampaign?.widgetDesign.position || "inline",
  );
  const [clientErrors, setClientErrors] = useState({});

  const minimumEndDate = addOneDay(startDate);
  const hasDateError = Boolean(startDate && endDate && endDate <= startDate);
  const friendRewardEnabled = discountType === "both_people";
  const referrerRewardValueLabel =
    referrerRewardType === "fixed"
      ? `Reward value (${currencyCode})`
      : "Reward value (%)";
  const friendRewardValueLabel =
    friendRewardType === "fixed"
      ? `Reward value (${currencyCode})`
      : "Reward value (%)";
  const isSaving = fetcher.state !== "idle";
  const serverErrors = fetcher.data?.ok === false ? fetcher.data.errors : {};
  const errors = { ...serverErrors, ...clientErrors };
  const saveButtonText = editingCampaign
    ? "Save changes"
    : status === "active"
      ? "Save and activate"
      : status === "paused"
        ? "Save as paused"
        : "Save as draft";

  const selectedPageLabels = useMemo(
    () =>
      displayPageOptions
        .filter((page) => selectedPages.includes(page.id))
        .map((page) => page.label)
        .join(", "),
    [selectedPages],
  );

  const togglePage = (pageId) => {
    setSelectedPages((currentPages) => {
      if (pageId === "all") {
        return currentPages.includes("all")
          ? []
          : displayPageOptions.map((page) => page.id);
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
    campaignId: editingCampaign?.id || "",
    name,
    status,
    startDate,
    endDate,
    displayPages: selectedPages,
    discountType,
    referrerReward: {
      type: referrerRewardType,
      value: referrerRewardValue,
      minimumOrderValue: referrerMinimumOrderValue,
      expiryDays: referrerExpiryDays,
    },
    friendReward: {
      type: friendRewardType,
      value: friendRewardValue,
      minimumOrderValue: friendMinimumOrderValue,
      expiryDays: friendExpiryDays,
    },
    repeatRules: {
      mode: repeatMode,
      cooldownDays,
      maxRewards,
    },
    abuseProtection,
    widgetDesign: {
      title: widgetTitle,
      description: widgetSubtitle,
      buttonText,
      successMessage,
      backgroundColor,
      textColor,
      buttonColor,
      borderRadius,
      position: widgetPosition,
    },
  });

  const fieldError = (field) =>
    errors?.[field] ? (
      <strong className="rewardloop-field-error">{errors[field]}</strong>
    ) : null;

  const saveOffer = () => {
    const payload = buildPayload();
    const validationErrors = validateReferralOffer(payload);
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
      shopify.toast.show(fetcher.data.message || "Referral offer saved.");
      return;
    }

    shopify.toast.show(
      fetcher.data.message || "Could not save referral offer.",
      {
        isError: true,
      },
    );
  }, [fetcher.data, shopify]);

  return (
    <s-page
      heading={
        editingCampaign ? "Edit referral offer" : "Create referral offer"
      }
    >
      <s-button
        disabled={isSaving}
        onClick={saveOffer}
        slot="primary-action"
        variant="primary"
      >
        {isSaving ? "Saving..." : saveButtonText}
      </s-button>
      <s-button
        onClick={() => navigate("/app/referral-discounts")}
        slot="secondary-actions"
      >
        Back
      </s-button>

      <s-section>
        <div className="rewardloop-setup-hero">
          <div>
            <s-text type="strong">
              Set up a referral offer for your store
            </s-text>
            <p>
              Choose where the offer appears, what reward customers get, and
              what message they see. You can save it as a draft before making it
              live.
            </p>
          </div>
          <div className="rewardloop-setup-pill-row">
            <span>Where it shows</span>
            <span>Rewards</span>
            <span>Widget message</span>
          </div>
        </div>
      </s-section>

      <s-section>
        <div className="rewardloop-builder-layout">
          <div className="rewardloop-builder-main">
            <div className="rewardloop-builder-card">
              <div className="rewardloop-form-section rewardloop-form-section-compact">
                <div className="rewardloop-section-heading">
                  <span>1</span>
                  <div>
                    <s-text type="strong">Name and schedule your offer</s-text>
                    <s-text>
                      Give this offer a name and choose when it should start and
                      end. Draft offers will not appear on your store.
                    </s-text>
                  </div>
                </div>

                <div className="rewardloop-form-grid">
                  <label
                    className={`rewardloop-field ${
                      errors.name ? "rewardloop-field-invalid" : ""
                    }`}
                  >
                    <span>Offer name</span>
                    <input
                      onChange={(event) => setName(event.target.value)}
                      placeholder="Example: Give 10%, Get 15%"
                      value={name}
                    />
                    <small>
                      This name is only for you. Customers will not see it.
                    </small>
                    {fieldError("name")}
                  </label>
                  <label
                    className={`rewardloop-field ${
                      errors.status ? "rewardloop-field-invalid" : ""
                    }`}
                  >
                    <span>Offer status</span>
                    <select
                      onChange={(event) => setStatus(event.target.value)}
                      value={status}
                    >
                      <option value="draft">Draft</option>
                      <option value="active">Active</option>
                      <option value="paused">Paused</option>
                    </select>
                    <small>
                      Use Draft while setting up. Choose Active when you are
                      ready to show it on your store.
                    </small>
                    {fieldError("status")}
                  </label>
                  <label
                    className={`rewardloop-field ${
                      errors.startDate ? "rewardloop-field-invalid" : ""
                    }`}
                  >
                    <span>Start date</span>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(event) => updateStartDate(event.target.value)}
                    />
                    <small>The offer can start showing from this date.</small>
                    {fieldError("startDate")}
                  </label>
                  <label
                    className={`rewardloop-field ${
                      errors.endDate ? "rewardloop-field-invalid" : ""
                    }`}
                  >
                    <span>End date</span>
                    <input
                      min={minimumEndDate}
                      type="date"
                      value={endDate}
                      onChange={(event) => setEndDate(event.target.value)}
                    />
                    <small>The offer stops showing after this date.</small>
                    {fieldError("endDate")}
                  </label>
                </div>

                {hasDateError ? (
                  <div className="rewardloop-inline-alert">
                    End date must be later than the start date.
                  </div>
                ) : null}

                <div className="rewardloop-subsection">
                  <div className="rewardloop-subsection-heading">
                    <s-text type="strong">
                      Choose where the offer appears
                    </s-text>
                    <p>
                      Select the pages where customers should see this offer.
                      Product pages are a good place to start.
                    </p>
                  </div>
                  <div className="rewardloop-page-choice-grid">
                    {displayPageOptions.map((page) => (
                      <label
                        aria-label={page.label}
                        className={`rewardloop-page-choice ${
                          selectedPages.includes(page.id)
                            ? "rewardloop-page-choice-selected"
                            : ""
                        }`}
                        htmlFor={`display-page-${page.id}`}
                        key={page.id}
                      >
                        <input
                          checked={selectedPages.includes(page.id)}
                          id={`display-page-${page.id}`}
                          onChange={() => togglePage(page.id)}
                          type="checkbox"
                        />
                        <span>
                          <strong>{page.label}</strong>
                          <small>{page.description}</small>
                        </span>
                      </label>
                    ))}
                  </div>
                  {fieldError("displayPages")}
                </div>
              </div>
            </div>

            <div className="rewardloop-builder-card">
              <div className="rewardloop-form-section rewardloop-form-section-compact">
                <div className="rewardloop-section-heading">
                  <span>2</span>
                  <div>
                    <s-text type="strong">Choose who gets the reward</s-text>
                    <s-text>
                      Decide if only the customer who shares gets a reward, or
                      if both the customer and their friend get rewards.
                    </s-text>
                  </div>
                </div>

                <div className="rewardloop-choice-grid">
                  <label
                    className={`rewardloop-choice-card ${
                      discountType === "referrer_only"
                        ? "rewardloop-choice-card-selected"
                        : ""
                    }`}
                  >
                    <input
                      checked={discountType === "referrer_only"}
                      name="discountType"
                      onChange={() => setDiscountType("referrer_only")}
                      type="radio"
                    />
                    <strong>Reward only the customer who shares</strong>
                    <small>
                      The customer gets a discount after their friend
                      subscribes. The friend does not get a discount.
                    </small>
                  </label>
                  <label
                    className={`rewardloop-choice-card ${
                      discountType === "both_people"
                        ? "rewardloop-choice-card-selected"
                        : ""
                    }`}
                  >
                    <input
                      checked={discountType === "both_people"}
                      name="discountType"
                      onChange={() => setDiscountType("both_people")}
                      type="radio"
                    />
                    <strong>Reward the customer and their friend</strong>
                    <small>
                      The friend gets a discount for subscribing, and the
                      customer gets a reward after the referral is confirmed.
                    </small>
                  </label>
                </div>
              </div>
            </div>

            <div className="rewardloop-builder-card">
              <div className="rewardloop-form-section rewardloop-form-section-compact">
                <div className="rewardloop-section-heading">
                  <span>3</span>
                  <div>
                    <s-text type="strong">Set the reward details</s-text>
                    <s-text>
                      Choose the reward type and value. Keep it simple so
                      customers understand the offer quickly.
                    </s-text>
                  </div>
                </div>

                <div
                  className={
                    friendRewardEnabled
                      ? "rewardloop-reward-panels"
                      : "rewardloop-reward-panels rewardloop-reward-panels-single"
                  }
                >
                  <div className="rewardloop-panel">
                    <div>
                      <s-text type="strong">Customer reward</s-text>
                      <p className="rewardloop-helper-text">
                        This is what the sharing customer gets after their
                        friend subscribes using the referral link.
                      </p>
                    </div>
                    <div className="rewardloop-form-grid">
                      <label className="rewardloop-field">
                        <span>Reward type</span>
                        <select
                          value={referrerRewardType}
                          onChange={(event) =>
                            setReferrerRewardType(event.target.value)
                          }
                        >
                          <option value="percentage">
                            Percentage discount
                          </option>
                          <option value="fixed">Fixed amount discount</option>
                          <option value="free_shipping">Free shipping</option>
                        </select>
                        {fieldError("referrerRewardType")}
                      </label>
                      <label
                        className={`rewardloop-field ${
                          errors.referrerRewardValue
                            ? "rewardloop-field-invalid"
                            : ""
                        }`}
                      >
                        <span>{referrerRewardValueLabel}</span>
                        <input
                          disabled={referrerRewardType === "free_shipping"}
                          min="0"
                          onChange={(event) =>
                            setReferrerRewardValue(event.target.value)
                          }
                          type="number"
                          value={referrerRewardValue}
                        />
                        <small>
                          {referrerRewardType === "free_shipping"
                            ? "No value is needed for free shipping."
                            : referrerRewardType === "fixed"
                              ? `This amount uses your store currency. Example: 10 means ${formatMoney(
                                  10,
                                  currencyCode,
                                )} off.`
                              : "Enter 15 for 15% off."}
                        </small>
                        {fieldError("referrerRewardValue")}
                      </label>
                      <label
                        className={`rewardloop-field ${
                          errors.referrerMinimumOrderValue
                            ? "rewardloop-field-invalid"
                            : ""
                        }`}
                      >
                        <span>Minimum order amount</span>
                        <input
                          min="0"
                          onChange={(event) =>
                            setReferrerMinimumOrderValue(event.target.value)
                          }
                          type="number"
                          value={referrerMinimumOrderValue}
                        />
                        <small>
                          Enter 0 if customers can use this reward on any order.
                        </small>
                        {fieldError("referrerMinimumOrderValue")}
                      </label>
                      <label
                        className={`rewardloop-field ${
                          errors.referrerExpiryDays
                            ? "rewardloop-field-invalid"
                            : ""
                        }`}
                      >
                        <span>Reward expires after</span>
                        <input
                          min="1"
                          onChange={(event) =>
                            setReferrerExpiryDays(event.target.value)
                          }
                          type="number"
                          value={referrerExpiryDays}
                        />
                        <small>Number of days the reward can be used.</small>
                        {fieldError("referrerExpiryDays")}
                      </label>
                    </div>
                  </div>

                  {friendRewardEnabled ? (
                    <div className="rewardloop-panel rewardloop-friend-panel">
                      <div>
                        <s-text type="strong">Friend reward</s-text>
                        <p className="rewardloop-helper-text">
                          This is what the friend receives after they enter
                          their email through a referral link.
                        </p>
                      </div>
                      <div className="rewardloop-form-grid">
                        <label className="rewardloop-field">
                          <span>Reward type</span>
                          <select
                            value={friendRewardType}
                            onChange={(event) =>
                              setFriendRewardType(event.target.value)
                            }
                          >
                            <option value="percentage">
                              Percentage discount
                            </option>
                            <option value="fixed">Fixed amount discount</option>
                            <option value="free_shipping">Free shipping</option>
                          </select>
                          {fieldError("friendRewardType")}
                        </label>
                        <label
                          className={`rewardloop-field ${
                            errors.friendRewardValue
                              ? "rewardloop-field-invalid"
                              : ""
                          }`}
                        >
                          <span>{friendRewardValueLabel}</span>
                          <input
                            disabled={friendRewardType === "free_shipping"}
                            min="0"
                            onChange={(event) =>
                              setFriendRewardValue(event.target.value)
                            }
                            type="number"
                            value={friendRewardValue}
                          />
                          <small>
                            {friendRewardType === "free_shipping"
                              ? "No value is needed for free shipping."
                              : friendRewardType === "fixed"
                                ? `This amount uses your store currency. Example: 10 means ${formatMoney(
                                    10,
                                    currencyCode,
                                  )} off.`
                                : "Enter 10 for 10% off."}
                          </small>
                          {fieldError("friendRewardValue")}
                        </label>
                        <label
                          className={`rewardloop-field ${
                            errors.friendMinimumOrderValue
                              ? "rewardloop-field-invalid"
                              : ""
                          }`}
                        >
                          <span>Minimum order amount</span>
                          <input
                            min="0"
                            onChange={(event) =>
                              setFriendMinimumOrderValue(event.target.value)
                            }
                            type="number"
                            value={friendMinimumOrderValue}
                          />
                          <small>
                            Enter 0 if the friend can use this reward on any
                            order.
                          </small>
                          {fieldError("friendMinimumOrderValue")}
                        </label>
                        <label
                          className={`rewardloop-field ${
                            errors.friendExpiryDays
                              ? "rewardloop-field-invalid"
                              : ""
                          }`}
                        >
                          <span>Reward expires after</span>
                          <input
                            min="1"
                            onChange={(event) =>
                              setFriendExpiryDays(event.target.value)
                            }
                            type="number"
                            value={friendExpiryDays}
                          />
                          <small>Number of days the reward can be used.</small>
                          {fieldError("friendExpiryDays")}
                        </label>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="rewardloop-builder-card">
              <div className="rewardloop-form-section rewardloop-form-section-compact">
                <div className="rewardloop-section-heading">
                  <span>4</span>
                  <div>
                    <s-text type="strong">
                      Choose when the reward is unlocked
                    </s-text>
                    <s-text>
                      For now, the reward unlocks when the friend subscribes.
                      Order-based rewards can be added later.
                    </s-text>
                  </div>
                </div>

                <div className="rewardloop-choice-grid">
                  <label className="rewardloop-choice-card rewardloop-choice-card-selected">
                    <input checked name="trigger" readOnly type="radio" />
                    <strong>Friend subscribes</strong>
                    <small>
                      Unlock the reward when the friend enters a valid email in
                      the widget.
                    </small>
                  </label>
                  <label className="rewardloop-choice-card rewardloop-muted-choice">
                    <input disabled name="trigger" type="radio" />
                    <strong>Friend places first order</strong>
                    <small>
                      Unlock the reward after the friend buys for the first
                      time. This can be added later.
                    </small>
                  </label>
                </div>
              </div>
            </div>

            <div className="rewardloop-builder-card">
              <div className="rewardloop-form-section rewardloop-form-section-compact">
                <div className="rewardloop-section-heading">
                  <span>5</span>
                  <div>
                    <s-text type="strong">
                      Prevent fake or repeated referrals
                    </s-text>
                    <s-text>
                      Keep these protections on to avoid giving rewards for
                      self-referrals, duplicate emails, or repeated abuse.
                    </s-text>
                  </div>
                </div>

                <div className="rewardloop-page-choice-grid rewardloop-protection-grid">
                  {protectionOptions.map((rule) => (
                    <label
                      aria-label={rule.label}
                      className={`rewardloop-page-choice ${
                        abuseProtection[rule.key]
                          ? "rewardloop-page-choice-selected"
                          : ""
                      }`}
                      htmlFor={`protection-${rule.key}`}
                      key={rule.label}
                    >
                      <input
                        checked={abuseProtection[rule.key]}
                        id={`protection-${rule.key}`}
                        onChange={() =>
                          setAbuseProtection((current) => ({
                            ...current,
                            [rule.key]: !current[rule.key],
                          }))
                        }
                        type="checkbox"
                      />
                      <span>
                        <strong>{rule.label}</strong>
                        <small>{rule.help}</small>
                      </span>
                    </label>
                  ))}
                </div>

                <div className="rewardloop-repeat-controls">
                  <label
                    className={`rewardloop-field rewardloop-wide-field ${
                      errors.repeatMode ? "rewardloop-field-invalid" : ""
                    }`}
                  >
                    <span>Can the same customer earn again?</span>
                    <select
                      value={repeatMode}
                      onChange={(event) => setRepeatMode(event.target.value)}
                    >
                      <option value="no">No, only once for this offer</option>
                      <option value="store">No, only once per store</option>
                      <option value="cooldown">Yes, after cooldown days</option>
                      <option value="unlimited">Yes, unlimited</option>
                    </select>
                    <small>
                      Choose whether the same customer can earn another reward
                      from this offer.
                    </small>
                    {fieldError("repeatMode")}
                  </label>
                  <label
                    className={`rewardloop-field ${
                      errors.cooldownDays ? "rewardloop-field-invalid" : ""
                    }`}
                  >
                    <span>Wait time before another reward</span>
                    <input
                      disabled={repeatMode !== "cooldown"}
                      min="1"
                      onChange={(event) => setCooldownDays(event.target.value)}
                      type="number"
                      value={cooldownDays}
                    />
                    <small>
                      Number of days before the same customer can earn again.
                    </small>
                    {fieldError("cooldownDays")}
                  </label>
                  <label
                    className={`rewardloop-field ${
                      errors.maxRewards ? "rewardloop-field-invalid" : ""
                    }`}
                  >
                    <span>Maximum rewards per customer</span>
                    <input
                      disabled={repeatMode === "no" || repeatMode === "store"}
                      min="1"
                      onChange={(event) => setMaxRewards(event.target.value)}
                      type="number"
                      value={maxRewards}
                    />
                    <small>
                      Limits how many rewards one customer can earn.
                    </small>
                    {fieldError("maxRewards")}
                  </label>
                </div>
              </div>
            </div>

            <div className="rewardloop-builder-card">
              <div className="rewardloop-form-section rewardloop-form-section-compact">
                <div className="rewardloop-section-heading">
                  <span>6</span>
                  <div>
                    <s-text type="strong">
                      Write the message customers will see
                    </s-text>
                    <s-text>
                      This message appears on your store before customers join.
                      The preview updates as you type.
                    </s-text>
                  </div>
                </div>

                <div className="rewardloop-form-grid">
                  <label
                    className={`rewardloop-field ${
                      errors.widgetTitle ? "rewardloop-field-invalid" : ""
                    }`}
                  >
                    <span>Widget title</span>
                    <input
                      onChange={(event) => setWidgetTitle(event.target.value)}
                      placeholder="Example: Give 10%, Get 15%"
                      value={widgetTitle}
                    />
                    <small>A short title that explains the offer.</small>
                    {fieldError("widgetTitle")}
                  </label>
                  <label
                    className={`rewardloop-field ${
                      errors.buttonText ? "rewardloop-field-invalid" : ""
                    }`}
                  >
                    <span>Button text</span>
                    <input
                      onChange={(event) => setButtonText(event.target.value)}
                      placeholder="Example: Join & Get Link"
                      value={buttonText}
                    />
                    <small>Text shown on the main widget button.</small>
                    {fieldError("buttonText")}
                  </label>
                  <label
                    className={`rewardloop-field rewardloop-wide-field ${
                      errors.widgetSubtitle ? "rewardloop-field-invalid" : ""
                    }`}
                  >
                    <span>Widget description</span>
                    <textarea
                      onChange={(event) =>
                        setWidgetSubtitle(event.target.value)
                      }
                      placeholder="Explain what customers get and what their friend gets."
                      rows="3"
                      value={widgetSubtitle}
                    />
                    <small>
                      Explain what customers get and what their friend gets.
                    </small>
                    {fieldError("widgetSubtitle")}
                  </label>
                  <label
                    className={`rewardloop-field rewardloop-wide-field ${
                      errors.successMessage ? "rewardloop-field-invalid" : ""
                    }`}
                  >
                    <span>Message after customer joins</span>
                    <input
                      onChange={(event) =>
                        setSuccessMessage(event.target.value)
                      }
                      placeholder="Example: Your referral link is ready."
                      value={successMessage}
                    />
                    <small>
                      Shown after the customer joins and gets their referral
                      link.
                    </small>
                    {fieldError("successMessage")}
                  </label>
                  <label
                    className={`rewardloop-field rewardloop-color-field ${
                      errors.backgroundColor ? "rewardloop-field-invalid" : ""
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
                    <code>{backgroundColor}</code>
                    {fieldError("backgroundColor")}
                  </label>
                  <label
                    className={`rewardloop-field rewardloop-color-field ${
                      errors.textColor ? "rewardloop-field-invalid" : ""
                    }`}
                  >
                    <span>Widget text color</span>
                    <input
                      onChange={(event) => setTextColor(event.target.value)}
                      type="color"
                      value={textColor}
                    />
                    <code>{textColor}</code>
                    {fieldError("textColor")}
                  </label>
                  <label
                    className={`rewardloop-field rewardloop-color-field ${
                      errors.buttonColor ? "rewardloop-field-invalid" : ""
                    }`}
                  >
                    <span>Widget button color</span>
                    <input
                      onChange={(event) => setButtonColor(event.target.value)}
                      type="color"
                      value={buttonColor}
                    />
                    <code>{buttonColor}</code>
                    {fieldError("buttonColor")}
                  </label>
                  <label
                    className={`rewardloop-field ${
                      errors.borderRadius ? "rewardloop-field-invalid" : ""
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
                  <label className="rewardloop-field">
                    <span>Widget position</span>
                    <select
                      value={widgetPosition}
                      onChange={(event) =>
                        setWidgetPosition(event.target.value)
                      }
                    >
                      <option value="inline">Inline block</option>
                      <option value="bar">Floating bottom bar</option>
                      <option value="popup">Popup modal</option>
                    </select>
                  </label>
                </div>
              </div>
            </div>
          </div>

          <aside className="rewardloop-builder-aside">
            <div className="rewardloop-side-card">
              <div className="rewardloop-preview-card">
                <s-text type="strong">Live widget preview</s-text>
                <div
                  className={`rewardloop-widget-preview rewardloop-widget-preview-${widgetPosition}`}
                  style={{
                    backgroundColor,
                    borderRadius: `${borderRadius || 0}px`,
                    color: textColor,
                  }}
                >
                  <strong>{widgetTitle || "Your widget title"}</strong>
                  <p style={{ color: textColor }}>
                    {widgetSubtitle || "Your widget message appears here."}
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
                  <small>{successMessage}</small>
                </div>
              </div>
            </div>

            <div className="rewardloop-side-card">
              <div className="rewardloop-preview-card">
                <s-text type="strong">Offer summary</s-text>
                <dl className="rewardloop-summary-list">
                  <div>
                    <dt>Shows on</dt>
                    <dd>{selectedPageLabels || "None selected"}</dd>
                  </div>
                  <div>
                    <dt>Reward unlocks when</dt>
                    <dd>Friend subscribes</dd>
                  </div>
                  <div>
                    <dt>Customer reward</dt>
                    <dd>
                      {rewardLabel(
                        referrerRewardType,
                        referrerRewardValue,
                        currencyCode,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Friend reward</dt>
                    <dd>
                      {friendRewardEnabled
                        ? rewardLabel(
                            friendRewardType,
                            friendRewardValue,
                            currencyCode,
                          )
                        : "No reward for friend"}
                    </dd>
                  </div>
                  <div>
                    <dt>Repeat rewards</dt>
                    <dd>
                      {repeatMode === "cooldown"
                        ? `After ${cooldownDays || 0} days`
                        : repeatMode === "unlimited"
                          ? `Unlimited, max ${maxRewards || 0}`
                          : "Once only"}
                    </dd>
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
