import React, { useState, useEffect, useCallback } from "react";
import { useStore } from "../../store/useStore";
import {
  ArrowLeft,
  User as UserIcon,
  PencilSimple,
  Warning,
  Star,
  Heart,
  Trophy,
  CalendarBlank,
  Shield,
} from "@phosphor-icons/react";
import { motion } from "motion/react";
import { toast } from "react-hot-toast";
import { userService } from "../../services/userService";
import { OnboardingModal } from "../OnboardingModal";
import { getEquippedTitle } from "../../utils/titleUtils";
import { getImprovementFocusDisplayList } from "../../constants/improvementFocus";

function calculateAge(dobStr?: string | null): number | null {
  if (!dobStr || typeof dobStr !== "string") return null;
  const trimmed = dobStr.trim();
  if (!trimmed) return null;
  let birthYear, birthMonth, birthDay;
  if (trimmed.includes("-")) {
    const parts = trimmed.split("-");
    if (parts.length < 3) return null;
    birthYear = parseInt(parts[0], 10);
    birthMonth = parseInt(parts[1], 10) - 1;
    birthDay = parseInt(parts[2], 10);
  } else if (trimmed.includes("/")) {
    const parts = trimmed.split("/");
    if (parts.length < 3) return null;
    if (parts[0].length === 4) {
      birthYear = parseInt(parts[0], 10);
      birthMonth = parseInt(parts[1], 10) - 1;
      birthDay = parseInt(parts[2], 10);
    } else {
      birthMonth = parseInt(parts[0], 10) - 1;
      birthDay = parseInt(parts[1], 10);
      birthYear = parseInt(parts[2], 10);
    }
  } else {
    const parsed = new Date(trimmed);
    if (isNaN(parsed.getTime())) return null;
    birthYear = parsed.getFullYear();
    birthMonth = parsed.getMonth();
    birthDay = parsed.getDate();
  }
  if (isNaN(birthYear) || isNaN(birthMonth) || isNaN(birthDay)) return null;
  const today = new Date();
  let age = today.getFullYear() - birthYear;
  const m = today.getMonth() - birthMonth;
  if (m < 0 || (m === 0 && today.getDate() < birthDay)) {
    age--;
  }
  return age >= 0 ? age : null;
}

function ProfileSkeleton() {
  return (
    <div className="space-y-6 animate-pulse p-1" id="profile-skeleton-view">
      <div className="flex items-center gap-4 bg-text/[0.02] border border-line rounded-3xl p-6">
        <div className="w-16 h-16 rounded-2xl bg-surface" />
        <div className="space-y-2 flex-1">
          <div className="h-5 bg-surface rounded-md w-32" />
          <div className="h-3.5 bg-surface rounded-md w-48" />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-surface border border-line rounded-2xl p-5 space-y-2">
            <div className="h-3 bg-surface rounded w-16" />
            <div className="h-4.5 bg-surface rounded w-32" />
          </div>
        ))}
      </div>
    </div>
  );
}

interface ProfileScreenProps {
  onBack: () => void;
}

export function ProfileScreen({ onBack }: ProfileScreenProps) {
  const { user, firebaseUser } = useStore();
  const [isEditing, setIsEditing] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(!user);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const fetchProfile = useCallback(async (showLoading = true) => {
    if (showLoading) {
      setLoadingProfile(true);
    }
    setFetchError(null);
    try {
      console.log("[PROFILE SCREEN] Fetching authoritative profile from backend...");
      const data = await userService.getUserProfile();
      useStore.setState({ user: data });
    } catch (err: any) {
      console.error("[PROFILE SCREEN] Error fetching profile from backend:", err);
      setFetchError(err?.message || "Failed to load user profile.");
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile(!user);
  }, [fetchProfile, user?.id]);

  const activeUser = user;
  const equippedTitle = getEquippedTitle(activeUser);
  const userPhoto = firebaseUser?.photoURL || activeUser?.photoUrl || (activeUser as any)?.photo_url;
  const userInitial = activeUser?.name ? activeUser.name.charAt(0).toUpperCase() : "U";

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 15 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className="p-4 sm:p-6 md:p-8 max-w-2xl mx-auto space-y-7 pb-[calc(7.5rem+env(safe-area-inset-bottom))]"
    >
      {/* Header with back button */}
      <header className="flex items-center gap-4 pt-2 pb-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Settings"
          className="w-11 h-11 rounded-2xl bg-surface hover:bg-surface border border-line flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0"
          title="Back to Settings"
        >
          <ArrowLeft size={18} strokeWidth={2.5} className="text-text" aria-hidden="true" />
        </button>
        <div>
          <h1 className="text-2xl md:text-3xl font-heavy  text-text ">
            View Profile
          </h1>
          <p className="text-text text-xs   font-mono mt-0.5">
            Personal identity and profile details
          </p>
        </div>
      </header>

      {loadingProfile ? (
        <ProfileSkeleton />
      ) : fetchError ? (
        <div className="bg-surface border border-error rounded-3xl p-8 text-center space-y-5" id="profile-screen-error">
          <div className="w-14 h-14 rounded-2xl bg-error/15 border border-error flex items-center justify-center text-error mx-auto">
            <Warning size={24} aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h4 className="text-text font-heavy text-base  ">Connection Failure</h4>
            <p className="text-text text-xs leading-relaxed max-w-sm mx-auto">
              {fetchError || "The profile database couldn't be loaded at this time."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => fetchProfile(true)}
            className="w-full max-w-[200px] mx-auto py-3 bg-surface hover:bg-surface border border-line rounded-xl text-text text-xs font-heavy   transition-all cursor-pointer h-12 flex items-center justify-center"
          >
            Retry Connection
          </button>
        </div>
      ) : !activeUser ? (
        <div className="bg-surface border border-line rounded-3xl p-8 text-center space-y-4">
          <p className="text-text text-sm">No profile data available.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Identity Hub Header Card */}
          <div className="bg-surface border border-line/[0.08] rounded-3xl p-6 sm:p-7 flex items-center gap-5 relative overflow-hidden ">
            <div className="absolute inset-0 bg-hover blur-3xl rounded-full -top-12 -left-12 w-48 h-48 pointer-events-none" />
            <div className="w-16 h-16 rounded-2xl bg-surface border border-line flex items-center justify-center overflow-hidden shrink-0">
              {userPhoto ? (
                <img src={userPhoto} alt={`${activeUser.name || "User"}'s profile picture`} className="w-full h-full object-cover" />
              ) : (
                <span className="text-2xl font-heavy text-text">{userInitial}</span>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <h2 className="text-lg sm:text-xl font-heavy text-text leading-tight truncate">
                {activeUser.name || "Athlete"}
              </h2>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {(() => {
                  const email = firebaseUser?.email || activeUser.email;
                  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                    return <span className="text-xs text-text font-mono">Active User</span>;
                  }
                  return (
                    <a
                      href={`mailto:${email}`}
                      aria-label={`Email ${email}`}
                      className="text-xs text-text hover:text-text transition-colors font-mono underline decoration-line underline-offset-4 hover:decoration-line rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line"
                    >
                      {email}
                    </a>
                  );
                })()}
                {equippedTitle && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-accent border border-accent text-accent text-[10px] font-heavy   rounded-lg">
                    <Shield size={10} className="text-accent" />
                    {equippedTitle}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Personal Information Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Name */}
            <div className="bg-surface border border-line/[0.08] rounded-2xl p-5  flex flex-col justify-between">
              <div className="flex items-center gap-2 text-text">
                <UserIcon size={13} className="text-text" />
                <span className="text-[10px] font-mono font-bold   text-text">
                  Full Name
                </span>
              </div>
              <p className="text-text font-heavy text-sm mt-2">{activeUser.name || "Not specified"}</p>
            </div>

            {/* Age & Date of Birth */}
            <div className="bg-surface border border-line/[0.08] rounded-2xl p-5  flex flex-col justify-between">
              <div className="flex items-center gap-2 text-text">
                <CalendarBlank size={13} className="text-text" />
                <span className="text-[10px] font-mono font-bold   text-text">
                  Age & Date of Birth
                </span>
              </div>
              <p className="text-text font-heavy text-sm mt-2 font-mono">
                {activeUser.dob
                  ? `Age: ${calculateAge(activeUser.dob) !== null ? calculateAge(activeUser.dob) : "—"} • ${activeUser.dob}`
                  : "Not specified"}
              </p>
            </div>

            {/* Gender */}
            <div className="bg-surface border border-line/[0.08] rounded-2xl p-5  flex flex-col justify-between">
              <div className="flex items-center gap-2 text-text">
                <Star size={13} className="text-text" />
                <span className="text-[10px] font-mono font-bold   text-text">
                  Gender
                </span>
              </div>
              <p className="text-text font-heavy text-sm mt-2 capitalize">
                {activeUser.gender || "Not specified"}
              </p>
            </div>

            {/* Why OneDay */}
            <div className="bg-surface border border-line/[0.08] rounded-2xl p-5  flex flex-col justify-between">
              <div className="flex items-center gap-2 text-text">
                <Heart size={13} className="text-error" />
                <span className="text-[10px] font-mono font-bold   text-text">
                  Why OneDay
                </span>
              </div>
              {(activeUser.why_oneday || activeUser.whyOneday || activeUser.reasonForJoining) ? (
                <p className="text-text text-xs italic mt-2 leading-relaxed">
                  "{activeUser.why_oneday || activeUser.whyOneday || activeUser.reasonForJoining}"
                </p>
              ) : (
                <p className="text-secondary text-xs italic mt-2">Not specified</p>
              )}
            </div>
          </div>

          {/* What I Want To Improve Card */}
          <div className="bg-surface border border-line/[0.08] rounded-3xl p-5 sm:p-6 space-y-4 ">
            <div className="flex items-center gap-2 text-text">
              <Star size={14} className="text-secondary" />
              <span className="text-[10px] font-mono font-bold   text-text">
                What I Want To Improve
              </span>
            </div>
            {(() => {
              const items = getImprovementFocusDisplayList(
                activeUser.improvement_focus || activeUser.improvementFocus,
                activeUser.improvement_focus_other || activeUser.improvementFocusOther
              );
              if (items.length > 0) {
                return (
                  <div className="flex flex-wrap gap-2">
                    {items.map((item: string, i: number) => (
                      <span
                        key={i}
                        className="px-3.5 py-1.5 bg-surface border border-line rounded-xl text-secondary text-xs font-bold transition-all"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                );
              }
              return <p className="text-secondary text-xs italic">Not specified</p>;
            })()}
          </div>

          {/* Hobbies & Interests Card */}
          <div className="bg-surface border border-line/[0.08] rounded-3xl p-5 sm:p-6 space-y-4 ">
            <div className="flex items-center gap-2 text-text">
              <Star size={14} className="text-text" />
              <span className="text-[10px] font-mono font-bold   text-text">
                Hobbies & Interests
              </span>
            </div>
            {Array.isArray(activeUser.hobbies) && activeUser.hobbies.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {activeUser.hobbies.map((h: string, i: number) => (
                  <span
                    key={i}
                    className="px-3.5 py-1.5 bg-hover border border-line rounded-xl text-text text-xs font-bold transition-all"
                  >
                    {h}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-secondary text-xs italic">No hobbies declared yet.</p>
            )}
          </div>

          {/* Favorite Sports Card */}
          <div className="bg-surface border border-line/[0.08] rounded-3xl p-5 sm:p-6 space-y-4 ">
            <div className="flex items-center gap-2 text-text">
              <Trophy size={14} className="text-secondary" />
              <span className="text-[10px] font-mono font-bold   text-text">
                Favorite Sports
              </span>
            </div>
            {Array.isArray(activeUser.favouriteSports) && activeUser.favouriteSports.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {activeUser.favouriteSports.map((s: string, i: number) => (
                  <span
                    key={i}
                    className="px-3.5 py-1.5 bg-surface border border-line rounded-xl text-secondary text-xs font-bold transition-all"
                  >
                    {s}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-secondary text-xs italic">No sports selected yet.</p>
            )}
          </div>

          {/* Prominent Edit Profile Details Button */}
          <div className="pt-2">
            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={() => setIsEditing(true)}
              className="w-full py-4 bg-text text-bg font-heavy   text-xs rounded-2xl  hover:bg-text transition-all cursor-pointer flex items-center justify-center gap-2 h-14"
              id="edit-profile-action-btn"
            >
              <PencilSimple size={15} strokeWidth={2.5} />
              <span>Edit Profile Details</span>
            </motion.button>
          </div>
        </div>
      )}

      {/* Onboarding modal used as Profile Editor */}
      <OnboardingModal
        isOpen={isEditing}
        onComplete={async () => {
          setIsEditing(false);
          toast.success("Profile successfully saved to backend!");
          await fetchProfile(true);
        }}
        initialData={activeUser}
        isEditing={true}
      />
    </motion.div>
  );
}

export default ProfileScreen;
