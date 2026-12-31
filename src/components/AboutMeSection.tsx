import React, { useState, useEffect, useCallback } from 'react';
import { useStore } from '../store/useStore';
import {
  User as UserIcon,
  PencilSimple,
  Warning,
} from "@phosphor-icons/react";
import { OnboardingModal } from './OnboardingModal';
import { toast } from 'react-hot-toast';
import { userService } from '../services/userService';
import { getImprovementFocusDisplayList } from '../constants/improvementFocus';

function ProfileSkeleton() {
  return (
    <div className="bg-surface border border-line rounded-2xl p-6 space-y-6 animate-pulse" id="profile-skeleton">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-surface border border-line" />
          <div className="space-y-2">
            <div className="h-4 bg-surface rounded w-28" />
            <div className="h-3 bg-surface rounded w-48" />
          </div>
        </div>
        <div className="h-8 bg-surface rounded-xl w-24" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-bg border border-line rounded-xl p-4 space-y-2">
            <div className="h-3 bg-surface rounded w-16" />
            <div className="h-4 bg-surface rounded w-32" />
          </div>
        ))}
      </div>
      <div className="space-y-2">
        <div className="h-3 bg-surface rounded w-32" />
        <div className="flex gap-1.5">
          <div className="h-6 bg-surface rounded-lg w-16" />
          <div className="h-6 bg-surface rounded-lg w-20" />
          <div className="h-6 bg-surface rounded-lg w-12" />
        </div>
      </div>
      <div className="space-y-2">
        <div className="h-3 bg-surface rounded w-24" />
        <div className="flex gap-1.5">
          <div className="h-6 bg-surface rounded-lg w-14" />
          <div className="h-6 bg-surface rounded-lg w-16" />
        </div>
      </div>
    </div>
  );
}

export function AboutMeSection() {
  const { user } = useStore();
  const [isEditing, setIsEditing] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [profileData, setProfileData] = useState<any>(null);

  const fetchProfile = useCallback(async (showLoading = true) => {
    if (showLoading) {
      setLoadingProfile(true);
    }
    setFetchError(null);
    try {
      const data = await userService.getUserProfile();
      setProfileData(data);
      useStore.setState({ user: data });
    } catch (err: any) {
      console.error("[PROFILE] Error fetching profile from backend:", err);
      setFetchError(err?.message || "Failed to load user profile.");
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile(true);
  }, [fetchProfile]);

  if (loadingProfile) {
    return <ProfileSkeleton />;
  }

  if (fetchError) {
    return (
      <div className="bg-surface border border-error rounded-2xl p-6 text-center space-y-4" id="profile-error">
        <div className="w-10 h-10 rounded-xl bg-error/15 border border-error flex items-center justify-center text-error mx-auto">
          <Warning size={20} />
        </div>
        <div className="space-y-1">
          <h4 className="text-text font-bold text-sm">Failed to Load Profile</h4>
          <p className="text-text text-xs leading-relaxed">{fetchError}</p>
        </div>
        <button
          onClick={() => fetchProfile(true)}
          className="px-4 py-2 bg-surface hover:bg-surface border border-line rounded-xl text-text text-xs font-bold   transition-all cursor-pointer"
          id="retry-profile-btn"
        >
          Retry
        </button>
      </div>
    );
  }

  const activeUser = profileData || user;
  if (!activeUser) return null;

  return (
    <>
      <div className="bg-surface border border-line rounded-2xl p-6 space-y-6" id="about-me-section">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-hover border border-line flex items-center justify-center text-text">
              <UserIcon size={20} />
            </div>
            <div>
              <h3 className="text-sm font-heavy   text-text">About Me & Profile</h3>
              <p className="text-text text-xs mt-0.5">Manage your personal identity, hobbies, and discipline goals.</p>
            </div>
          </div>
          <button
            onClick={() => setIsEditing(true)}
            className="px-4 py-2 bg-surface hover:bg-surface border border-line rounded-xl text-text text-xs font-bold   transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
            id="edit-profile-btn"
          >
            <PencilSimple size={14} /> Edit Profile
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="bg-bg border border-line rounded-xl p-4">
            <span className="text-[10px] font-heavy   text-secondary">Name</span>
            <p className="text-text font-bold text-sm mt-1">{activeUser.name || "Champion"}</p>
          </div>

          <div className="bg-bg border border-line rounded-xl p-4">
            <span className="text-[10px] font-heavy   text-secondary">Age & DOB</span>
            <p className="text-text font-bold text-sm mt-1">
              {activeUser.dob ? `${activeUser.dob} (${activeUser.age ? `${activeUser.age} yrs` : ""})` : "Not specified"}
            </p>
          </div>

          <div className="bg-bg border border-line rounded-xl p-4">
            <span className="text-[10px] font-heavy   text-secondary">Gender</span>
            <p className="text-text font-bold text-sm mt-1 capitalize">{activeUser.gender || "Not specified"}</p>
          </div>

          <div className="bg-bg border border-line rounded-xl p-4">
            <span className="text-[10px] font-heavy   text-secondary">Why OneDay</span>
            {(activeUser.why_oneday || activeUser.whyOneday || activeUser.reasonForJoining) ? (
              <p className="text-text text-xs italic mt-1 line-clamp-2">
                "{activeUser.why_oneday || activeUser.whyOneday || activeUser.reasonForJoining}"
              </p>
            ) : (
              <p className="text-secondary text-xs italic mt-1">Not added yet</p>
            )}
          </div>
        </div>

        <div>
          <span className="text-[10px] font-heavy   text-secondary block mb-2">Hobbies & Interests</span>
          {Array.isArray(activeUser.hobbies) && activeUser.hobbies.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {activeUser.hobbies.map((h: string, i: number) => (
                <span key={i} className="px-3 py-1 bg-hover border border-line rounded-lg text-text text-xs font-bold">
                  {h}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-secondary text-xs italic">Not added yet</p>
          )}
        </div>

        <div>
          <span className="text-[10px] font-heavy   text-secondary block mb-2">Favorite Sports</span>
          {Array.isArray(activeUser.favouriteSports) && activeUser.favouriteSports.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {activeUser.favouriteSports.map((s: string, i: number) => (
                <span key={i} className="px-3 py-1 bg-surface border border-line rounded-lg text-secondary text-xs font-bold">
                  {s}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-secondary text-xs italic">Not added yet</p>
          )}
        </div>

        <div>
          <span className="text-[10px] font-heavy   text-secondary block mb-2">WHAT I WANT TO IMPROVE</span>
          {(() => {
            const items = getImprovementFocusDisplayList(
              activeUser.improvement_focus || activeUser.improvementFocus,
              activeUser.improvement_focus_other || activeUser.improvementFocusOther
            );
            if (items.length > 0) {
              return (
                <div className="flex flex-wrap gap-1.5">
                  {items.map((item: string, i: number) => (
                    <span key={i} className="px-3 py-1 bg-surface border border-line rounded-lg text-secondary text-xs font-bold">
                      {item}
                    </span>
                  ))}
                </div>
              );
            }
            return <p className="text-secondary text-xs italic">Not specified</p>;
          })()}
        </div>
      </div>

      <OnboardingModal
        isOpen={isEditing}
        onComplete={async () => {
          setIsEditing(false);
          toast.success("Profile updated successfully!");
          await fetchProfile(true);
        }}
        initialData={activeUser}
        isEditing={true}
      />
    </>
  );
}
