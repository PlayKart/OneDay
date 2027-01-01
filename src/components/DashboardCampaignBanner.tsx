import React, { useState, useEffect } from "react";
import {
  X,
} from "@phosphor-icons/react";
import { Button } from "./ui/Button";

interface DashboardCampaignBannerProps {
  onOpenShareStreak: () => void;
  user?: any;
}

export const DashboardCampaignBanner: React.FC<DashboardCampaignBannerProps> = ({
  onOpenShareStreak,
  user,
}) => {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const isDismissed = localStorage.getItem("oneday_campaign_dismissed") === "true";
    if (isDismissed) {
      setDismissed(true);
    }
  }, []);

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDismissed(true);
    localStorage.setItem("oneday_campaign_dismissed", "true");
  };

  // Check 18-day campaign duration if launch timestamp provided by backend
  if (user?.campaignLaunchTimestamp || user?.campaign_launch_timestamp || user?.campaignLaunchedAt) {
    const launchTime = new Date(
      user.campaignLaunchTimestamp || user.campaign_launch_timestamp || user.campaignLaunchedAt
    ).getTime();
    const eighteenDaysMs = 18 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    if (!isNaN(launchTime) && now - launchTime > eighteenDaysMs) {
      return null; // Expired
    }
  }

  // Check if backend reports campaign disabled/inactive
  if (user?.campaignActive === false || user?.campaign_active === false) {
    return null;
  }

  if (dismissed) return null;

  return (
    <section aria-label="Share your streak" className="rounded-card border border-line bg-surface p-4 text-left">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-15 font-medium text-text">Share your streak</p>
          <p className="mt-1 text-13 text-secondary">Send a card of your progress.</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="secondary" size="sm" onClick={onOpenShareStreak}>
            Share
          </Button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss share prompt"
            className="flex h-11 w-11 items-center justify-center rounded-control text-secondary transition-colors duration-200 ease-out hover:bg-hover hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X size={16} weight="regular" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
};
