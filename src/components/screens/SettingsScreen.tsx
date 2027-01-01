import { useState, useEffect, type ReactNode } from "react";
import { useStore } from "../../store/useStore";
import { auth } from "../../lib/firebase";
import { signOut } from "firebase/auth";
import { clearClientSessionStorage } from "../../utils/sessionCleanup";
import { quoteService } from "../../services/quoteService";
import { soundManager } from "../../lib/soundManager";
import {
  ArrowCounterClockwise,
  ArrowLeft,
  CaretRight,
  DownloadSimple,
  EnvelopeSimple,
  FileText,
  InstagramLogo,
  SignOut,
  SlidersHorizontal,
  SpeakerHigh,
  SpeakerSlash,
  ShieldCheck,
  Trophy,
  User,
} from "@phosphor-icons/react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "react-hot-toast";
import { PrivacyPage } from "../PrivacyPage";
import { TermsPage } from "../TermsPage";
import { ProfileScreen } from "./ProfileScreen";
import { ProgressionScreen } from "./ProgressionScreen";
import { AccountScreen } from "./AccountScreen";
import { getEquippedTitle } from "../../utils/titleUtils";
import { StreakProtectionSection } from "../settings/StreakProtectionSection";
import { ONEDAY_CONTACT } from "../../constants";
import { Button } from "../ui";
import { MonolithLogo } from "../MonolithLogo";
import { notifyRouteChange } from "../../utils/routes";
import { dispatchReplayTour } from "../../utils/tourEvents";

export type SettingsSubView =
  | "main"
  | "profile"
  | "progress"
  | "account"
  | "privacy"
  | "terms";

const getInitialView = (): SettingsSubView => {
  if (typeof window !== "undefined") {
    const path = window.location.pathname;
    if (path === "/settings/profile" || path === "/profile") return "profile";
    if (path === "/settings/progress" || path === "/progress") return "progress";
    if (path === "/settings/account" || path === "/account") return "account";
    if (path === "/settings/privacy" || path === "/privacy") return "privacy";
    if (path === "/settings/terms" || path === "/terms") return "terms";
  }
  return "main";
};

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="px-1 text-14 font-medium text-secondary">{title}</h2>
      <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
        {children}
      </div>
    </section>
  );
}

function Row({
  icon,
  title,
  description,
  trailing,
  onClick,
  href,
  ariaLabel,
  danger,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  trailing?: ReactNode;
  onClick?: () => void;
  href?: string;
  ariaLabel?: string;
  danger?: boolean;
}) {
  const inner = (
    <>
      <span
        aria-hidden="true"
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-line ${
          danger ? "text-error" : "text-text"
        }`}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className={`block text-15 font-medium ${danger ? "text-error" : "text-text"}`}>
          {title}
        </span>
        {description && (
          <span className="mt-0.5 block text-14 text-secondary break-anywhere">{description}</span>
        )}
      </span>
      {trailing ?? (
        <CaretRight size={18} aria-hidden="true" className="shrink-0 text-secondary" />
      )}
    </>
  );

  const className =
    "flex min-h-[56px] w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-200 ease-out hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent";

  if (href) {
    const external = href.startsWith("http");
    return (
      <a
        href={href}
        aria-label={ariaLabel}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        className={className}
      >
        {inner}
      </a>
    );
  }

  return (
    <button type="button" onClick={onClick} aria-label={ariaLabel} className={className}>
      {inner}
    </button>
  );
}

export function SettingsScreen() {
  const { user, firebaseUser, setActiveTab } = useStore();

  // Navigation view within Settings
  const [settingsView, setSettingsView] = useState<SettingsSubView>(getInitialView);

  // Sign out confirmation modal (for direct inline access)
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [soundMuted, setSoundMuted] = useState(soundManager.isMuted());

  // Synchronize internal view navigation with browser URL and history
  const handleViewChange = (view: SettingsSubView) => {
    setSettingsView(view);
    const pathMap: Record<SettingsSubView, string> = {
      main: "/settings",
      profile: "/settings/profile",
      progress: "/settings/progress",
      account: "/settings/account",
      privacy: "/settings/privacy",
      terms: "/settings/terms",
    };
    const targetPath = pathMap[view] || "/settings";
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ tab: "settings", settingsView: view }, "", targetPath);
      notifyRouteChange();
    }
  };

  const handleBackToMain = () => {
    setSettingsView("main");
    if (
      window.history.state?.settingsView &&
      window.history.state.settingsView !== "main"
    ) {
      window.history.back();
    } else {
      window.history.pushState({ tab: "settings", settingsView: "main" }, "", "/settings");
      notifyRouteChange();
    }
  };

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const path = window.location.pathname;
      if (path === "/settings/profile" || path === "/profile") {
        setSettingsView("profile");
      } else if (path === "/settings/progress" || path === "/progress") {
        setSettingsView("progress");
      } else if (path === "/settings/account" || path === "/account") {
        setSettingsView("account");
      } else if (path === "/settings/privacy" || path === "/privacy") {
        setSettingsView("privacy");
      } else if (path === "/settings/terms" || path === "/terms") {
        setSettingsView("terms");
      } else if (path === "/settings") {
        setSettingsView("main");
      } else if (event.state && event.state.settingsView) {
        setSettingsView(event.state.settingsView);
      } else {
        setSettingsView("main");
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  if (!user && settingsView === "main") return null;

  const equippedTitle = getEquippedTitle(user);
  const userDisplayName = user?.name || firebaseUser?.displayName || "User";
  const userEmail = firebaseUser?.email || user?.email || "Signed in account";
  const userLevel = user?.level || 1;
  const userStreak = user?.currentStreak ?? user?.streak ?? 0;

  // Sign out handler
  const handleSignOutConfirm = async () => {
    try {
      await signOut(auth);
      clearClientSessionStorage();
      quoteService.clearCache();
      setConfirmSignOut(false);
      toast.success("Successfully signed out.");
    } catch (e: any) {
      toast.error(e?.message || "Failed to sign out.");
    }
  };

  // Data Export Handler
  const handleExportData = () => {
    try {
      const currentState = useStore.getState();
      const exportPayload = {
        app: "OneDay",
        version: "1.0",
        exportedAt: new Date().toISOString(),
        user: {
          id: user?.id || user?.userId || firebaseUser?.uid,
          name: userDisplayName,
          email: userEmail,
          level: userLevel,
          xp: user?.xp || 0,
          currentStreak: userStreak,
          equippedTitle: equippedTitle || null,
          hobbies: user?.hobbies || [],
          favouriteSports:
            user?.favouriteSports || (user as any)?.favorite_sports || [],
          reasonForJoining:
            user?.reasonForJoining || user?.whyOneday || user?.why_oneday || "",
        },
        habits: currentState.habits || [],
      };

      const dataStr =
        "data:text/json;charset=utf-8," +
        encodeURIComponent(JSON.stringify(exportPayload, null, 2));
      const downloadAnchor = document.createElement("a");
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute(
        "download",
        `oneday-data-export-${new Date().toISOString().split("T")[0]}.json`
      );
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      toast.success("Data exported successfully.");
    } catch (err: any) {
      console.error("Export data failed:", err);
      toast.error("Failed to export data.");
    }
  };

  const backButton = (
    <button
      type="button"
      onClick={handleBackToMain}
      className="inline-flex min-h-11 items-center gap-2 rounded-control px-2 text-15 font-medium text-secondary transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <ArrowLeft size={18} aria-hidden="true" />
      Back to Settings
    </button>
  );

  // SUBVIEW 1: VIEW PROFILE (/settings/profile)
  if (settingsView === "profile") {
    return <ProfileScreen onBack={handleBackToMain} />;
  }

  // SUBVIEW 2: PROGRESS & ACHIEVEMENTS (/settings/progress)
  if (settingsView === "progress") {
    return <ProgressionScreen onBack={handleBackToMain} />;
  }

  // SUBVIEW 3: ACCOUNT (/settings/account)
  if (settingsView === "account") {
    return (
      <AccountScreen
        onBack={handleBackToMain}
        onNavigatePrivacy={() => handleViewChange("privacy")}
        onNavigateTerms={() => handleViewChange("terms")}
      />
    );
  }

  // SUBVIEW 4: PRIVACY POLICY (/settings/privacy)
  if (settingsView === "privacy") {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 pb-28 pt-3 sm:px-6">
        {backButton}
        <PrivacyPage onBack={handleBackToMain} />
      </div>
    );
  }

  // SUBVIEW 5: TERMS OF SERVICE (/settings/terms)
  if (settingsView === "terms") {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 pb-28 pt-3 sm:px-6">
        {backButton}
        <TermsPage onBack={handleBackToMain} />
      </div>
    );
  }

  // MAIN SETTINGS VIEW (/settings)
  return (
    <div
      data-tour="settings-menu"
      className="mx-auto w-full max-w-xl space-y-6 px-5 pb-28 pt-6 sm:px-6"
    >
      <header className="space-y-1">
        <h1 className="text-28 font-heavy text-text">Settings</h1>
        <p className="text-15 text-secondary">Your account, habits and preferences.</p>
      </header>

      {/* Profile summary */}
      <button
        type="button"
        data-tour="settings-profile-card"
        onClick={() => handleViewChange("profile")}
        aria-label={`View profile for ${userDisplayName}`}
        className="flex w-full items-center gap-4 rounded-card border border-line bg-text p-5 text-left text-bg transition-opacity duration-200 ease-out hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-bg text-18 font-heavy text-text">
          {firebaseUser?.photoURL ? (
            <img
              src={firebaseUser.photoURL}
              alt={`${userDisplayName}'s profile avatar`}
              className="h-full w-full object-cover"
            />
          ) : (
            <span aria-hidden="true">{userDisplayName.charAt(0).toUpperCase()}</span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-17 font-heavy">{userDisplayName}</span>
          <span className="block truncate text-14 text-bg/65">{userEmail}</span>
          <span className="mt-1 block text-13 text-bg/65">
            Level {userLevel} · {userStreak} {userStreak === 1 ? "day" : "days"} streak
            {equippedTitle ? ` · ${equippedTitle}` : ""}
          </span>
        </span>
        <CaretRight size={20} aria-hidden="true" className="shrink-0" />
      </button>

      {/* Streak protection keeps its own card and behaviour */}
      <StreakProtectionSection />

      <Group title="Progress">
        <Row
          icon={<Trophy size={22} weight="regular" />}
          title="Progress & achievements"
          description="XP, level, titles and consistency records."
          onClick={() => handleViewChange("progress")}
        />
        <Row
          icon={<SlidersHorizontal size={22} weight="regular" />}
          title="Habits"
          description="Manage your active habits and routines."
          onClick={() => setActiveTab("habits")}
        />
      </Group>

      <Group title="Preferences">
        <Row
          icon={<ArrowCounterClockwise size={22} weight="regular" />}
          title="Replay walkthrough"
          description="See how OneDay works again."
          onClick={() => dispatchReplayTour()}
        />
        <div className="flex min-h-[56px] w-full items-center gap-3 px-4 py-3">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-line text-text"
          >
            {soundMuted ? <SpeakerSlash size={22} /> : <SpeakerHigh size={22} />}
          </span>
          <span className="min-w-0 flex-1">
            <span id="sound-toggle-label" className="block text-15 font-medium text-text">
              Sound effects
            </span>
            <span className="mt-0.5 block text-14 text-secondary">
              {soundMuted ? "Off" : "On"}
            </span>
          </span>
          <motion.button
            type="button"
            role="switch"
            aria-checked={!soundMuted}
            aria-labelledby="sound-toggle-label"
            onClick={() => {
              const next = soundManager.toggleMute();
              setSoundMuted(next);
            }}
            whileTap={{ scaleX: 0.86, scaleY: 0.92 }}
            transition={{ type: "spring", stiffness: 520, damping: 22 }}
            className={`relative flex h-11 w-12 shrink-0 items-center rounded-full border p-1 transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${
              soundMuted ? "justify-start border-line bg-bg" : "justify-end border-accent bg-accent"
            }`}
          >
            <span
              aria-hidden="true"
              className={`block h-6 w-6 rounded-full ${soundMuted ? "bg-text" : "bg-bg"}`}
            />
          </motion.button>
        </div>
      </Group>

      <Group title="Account">
        <Row
          icon={<User size={22} weight="regular" />}
          title="Account"
          description="Identity, sign-in provider and security."
          onClick={() => handleViewChange("account")}
        />
        <Row
          icon={<SignOut size={22} weight="regular" />}
          title="Sign out"
          description="Sign out of this device."
          onClick={() => setConfirmSignOut(true)}
        />
      </Group>

      <Group title="Data and privacy">
        <Row
          icon={<DownloadSimple size={22} weight="regular" />}
          title="Export my data"
          description="Download a copy of your OneDay data."
          onClick={handleExportData}
        />
        <Row
          icon={<ShieldCheck size={22} weight="regular" />}
          title="Privacy Policy"
          description="How OneDay handles and secures your information."
          onClick={() => handleViewChange("privacy")}
        />
        <Row
          icon={<FileText size={22} weight="regular" />}
          title="Terms & Conditions"
          description="Rules and conditions for using OneDay."
          onClick={() => handleViewChange("terms")}
        />
      </Group>

      <Group title="Support">
        <Row
          icon={<InstagramLogo size={22} weight="regular" />}
          title="Instagram"
          description={ONEDAY_CONTACT.instagramHandle}
          ariaLabel={`Follow OneDay on Instagram ${ONEDAY_CONTACT.instagramHandle}`}
          href={ONEDAY_CONTACT.instagramUrl}
        />
        <Row
          icon={<EnvelopeSimple size={22} weight="regular" />}
          title="Email support"
          description={ONEDAY_CONTACT.email}
          ariaLabel={`Send email to ${ONEDAY_CONTACT.email}`}
          href={ONEDAY_CONTACT.emailMailto}
        />
      </Group>

      <footer className="flex flex-col items-center gap-1.5 pt-4 text-center">
        <MonolithLogo
          size={24}
          onClick={() => setActiveTab("dashboard")}
          aria-label="OneDay, back to Today"
          className="mb-1 opacity-80"
        />
        <p className="text-14 font-medium text-secondary">OneDay</p>
        <p className="text-14 text-secondary">One day at a time.</p>
      </footer>

      {/* MODAL: SIGN OUT CONFIRMATION */}
      <AnimatePresence>
        {confirmSignOut && (
          <div className="fixed inset-0 z-[100] flex items-end justify-center p-4 sm:items-center">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-bg/80 backdrop-blur-md"
              onClick={() => setConfirmSignOut(false)}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="sign-out-title"
              initial={{ opacity: 0, y: "100%" }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: "100%" }}
              transition={{ type: "spring", damping: 26, stiffness: 320 }}
              className="relative z-10 w-full max-w-sm space-y-5 rounded-t-sheet border border-line bg-bg p-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] text-center sm:rounded-sheet sm:pb-7"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-card border border-line bg-surface text-text">
                <SignOut size={24} aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 id="sign-out-title" className="text-18 font-heavy text-text">
                  Sign out?
                </h3>
                <p className="text-15 text-secondary">
                  You will need to sign in again to open OneDay on this device.
                </p>
              </div>
              <div className="flex flex-col gap-2 pt-2">
                <Button variant="primary" size="md" fullWidth onClick={handleSignOutConfirm}>
                  Sign out
                </Button>
                <Button variant="outline" size="md" fullWidth onClick={() => setConfirmSignOut(false)}>
                  Cancel
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default SettingsScreen;
