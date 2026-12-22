import { User } from "../types";
import { normalizeUser, normalizeGenderValue } from "../utils";
import { useStore } from "../store/useStore";
import { auth } from "../lib/firebase";
import { apiClient } from "../api/client";
import { normalizeTitleUpper, normalizeTitleItem, UserTitleModel } from "../utils/titleUtils";
import { getOnboardingErrorMessage, isOnboardingServerError, isOnboardingNetworkError } from "../utils/onboardingErrors";

export const userService = {
  /**
   * Fetches authoritative user profile from backend API (backed by Supabase).
   */
  async getUserProfile(existingUser?: User): Promise<User> {
    const fbUser = auth.currentUser || useStore.getState().firebaseUser;
    if (!fbUser) throw new Error("Not authenticated");

    const currentStoreUser = existingUser || useStore.getState().user;
    const profileStart = performance.now();

    try {
      const response = await apiClient.get("/api/users");
      const profileDuration = Math.round(performance.now() - profileStart);
      if (typeof import.meta !== "undefined" && (import.meta as any).env?.DEV) {
        console.log(`[PERF] backend getUserProfile via GET /api/users: ${profileDuration}ms`);
      }

      const rawData = response.data || {};
      const userData =
        rawData.user ||
        rawData.profile ||
        rawData.data?.user ||
        rawData.data?.profile ||
        rawData.data ||
        rawData.result ||
        rawData;

      const normalized = normalizeUser(
        {
          ...userData,
          id: fbUser.uid,
          userId: fbUser.uid,
          email: fbUser.email || userData.email || "",
          photoUrl: fbUser.photoURL || userData.photoUrl || currentStoreUser?.photoUrl || "",
        },
        currentStoreUser || undefined
      );

      return normalized;
    } catch (err: any) {
      console.warn(`[USER SERVICE] Backend getUserProfile failed:`, err?.message || err);

      // A cached profile is not authoritative for initial/session sync. Propagate
      // the failure so the app cannot mistake stale onboarding flags for a
      // successful backend load.
      throw err;
    }
  },

  /**
   * Updates user profile on backend API.
   * For onboarding completion: calls POST /api/onboarding.
   * For general profile updates: calls PUT /api/users or POST /api/onboarding.
   * CRITICAL: Never calls POST /api/users (to prevent duplicate key errors).
   */
  async updateProfile(data: Partial<User> & Record<string, any>): Promise<User> {
    const fbUser = auth.currentUser || useStore.getState().firebaseUser;
    if (!fbUser) throw new Error("Not authenticated");

    if (data.gender !== undefined) {
      data.gender = normalizeGenderValue(data.gender);
    }

    const whyValue = data.why_oneday ?? data.whyOneday ?? data.reasonForJoining ?? data.reason;
    if (whyValue !== undefined && whyValue !== null) {
      const cleanWhy = String(whyValue).trim();
      data.why_oneday = cleanWhy;
      data.whyOneday = cleanWhy;
      data.reasonForJoining = cleanWhy;
    }

    const whatValue = data.what_to_improve ?? data.whatToImprove;
    if (whatValue !== undefined && whatValue !== null) {
      const cleanWhat = String(whatValue).trim();
      data.what_to_improve = cleanWhat;
      data.whatToImprove = cleanWhat;
    }

    const currentUser = useStore.getState().user;
    const payload = {
      ...data,
      userId: fbUser.uid,
      id: fbUser.uid,
      email: fbUser.email || currentUser?.email || "",
      updatedAt: new Date().toISOString(),
    };

    let responseData: any = null;

    const isOnboardingCompletion = Boolean(
      data.onboarded || 
      data.hasCompletedOnboarding || 
      data.onboarding_completed ||
      data.why_oneday || 
      data.whyOneday ||
      data.what_to_improve ||
      data.whatToImprove ||
      data.date_of_birth ||
      data.dob
    );

    if (isOnboardingCompletion) {
      // Direct authoritative onboarding submission
      try {
        const response = await apiClient.post("/api/onboarding", payload);
        responseData = response.data;
      } catch (err: any) {
        console.error("[USER SERVICE] POST /api/onboarding failed:", err?.message || err);
        throw err;
      }
    } else {
      // General profile update
      try {
        const putRes = await apiClient.put("/api/users", payload);
        responseData = putRes.data;
      } catch (err: any) {
        try {
          const postRes = await apiClient.post("/api/onboarding", payload);
          responseData = postRes.data;
        } catch (fallbackErr: any) {
          console.error("[USER SERVICE] Profile update failed:", err?.message || fallbackErr?.message);
          throw (err?.response ? err : fallbackErr);
        }
      }
    }

    if (!responseData) {
      throw new Error("Backend database did not confirm profile write.");
    }

    const rawData = responseData || {};
    const updatedBackendUser = rawData.user || rawData.profile || rawData.data?.user || rawData.data?.profile || rawData.data || rawData;

    const mergedUser = normalizeUser(
      {
        ...currentUser,
        ...data,
        ...updatedBackendUser,
        id: fbUser.uid,
        userId: fbUser.uid,
        email: fbUser.email || updatedBackendUser?.email || currentUser?.email || "",
      },
      currentUser || undefined
    );

    return mergedUser;
  },

  /**
   * Correct the date of birth through the documented onboarding route.
   *
   * The backend contract for DOB correction is `POST /api/onboarding` with
   * exactly `{ dob: "YYYY-MM-DD" }`. No client age, age band, adult flag or
   * consent value is sent, and the backend decides the new classification.
   * A 202 is not treated as a confirmed change.
   */
  async correctDateOfBirth(dob: string): Promise<void> {
    const fbUser = auth.currentUser || useStore.getState().firebaseUser;
    if (!fbUser) throw new Error("Not authenticated");

    const value = String(dob || "").trim();
    if (!value) {
      throw Object.assign(new Error("Enter a valid date of birth."), { code: "DOB_REQUIRED" });
    }

    const response = await apiClient.post("/api/onboarding", { dob: value });
    if (response?.status === 202) {
      throw Object.assign(
        new Error("The server did not confirm the new date of birth. Try again."),
        { code: "DOB_NOT_CONFIRMED" }
      );
    }
  },

  /**
   * Sends the first two onboarding fields (name and date of birth) to the
   * backend and reads its decision. The backend decides the age band and the
   * access path, so the caller never derives either from a local age value.
   *
   * Returned paths:
   * - `guardianConsentRequired`: the account is 10–17 and onboarding is paused.
   * - `ineligible`: the account is below the minimum age.
   * - neither: the account may continue with the remaining onboarding steps.
   */
  async checkOnboardingEligibility(input: { fullName: string; dob: string }): Promise<{
    guardianConsentRequired: boolean;
    ineligible: boolean;
    dobRequired: boolean;
    status: string | null;
    nextRoute: string | null;
    accessCode: string | null;
  }> {
    const fbUser = auth.currentUser || useStore.getState().firebaseUser;
    if (!fbUser) throw new Error("Not authenticated");

    const readCode = (value: any): string => {
      const raw = value?.response?.data;
      const candidates = [raw?.code, raw?.error?.code, raw?.errorCode, raw?.error_code];
      for (const candidate of candidates) {
        if (typeof candidate === "string" && candidate.trim()) {
          return candidate.trim().toUpperCase();
        }
      }
      return "";
    };

    try {
      const response = await apiClient.post("/api/onboarding", {
        fullName: input.fullName.trim(),
        dob: input.dob.trim(),
      });
      const payload = response?.data?.data ?? response?.data ?? {};
      const parentalConsent =
        payload?.parentalConsent ?? payload?.parental_consent ?? null;
      const status =
        typeof payload?.status === "string" ? payload.status.trim() : null;
      const nextRoute =
        typeof payload?.nextRoute === "string" ? payload.nextRoute.trim() : null;

      return {
        guardianConsentRequired:
          parentalConsent?.required === true ||
          status === "parental_consent_required" ||
          nextRoute === "/parental-consent",
        ineligible: false,
        dobRequired: false,
        status,
        nextRoute,
        accessCode: null,
      };
    } catch (err: any) {
      const code = readCode(err);
      if (code === "ACCOUNT_INELIGIBLE") {
        return {
          guardianConsentRequired: false,
          ineligible: true,
          dobRequired: false,
          status: code,
          nextRoute: null,
          accessCode: code,
        };
      }
      if (code === "PARENTAL_CONSENT_PENDING") {
        return {
          guardianConsentRequired: true,
          ineligible: false,
          dobRequired: false,
          status: code,
          nextRoute: "/parental-consent",
          accessCode: code,
        };
      }
      // Every other PARENTAL_* refusal opens the guardian gate. The gate reads
      // the authoritative status and shows the matching screen (guest, pending,
      // declined, deletion, ineligible). A guest reaches its account prompt here.
      if (code.startsWith("PARENTAL_")) {
        return {
          guardianConsentRequired: true,
          ineligible: code === "PARENTAL_ACCESS_INELIGIBLE",
          dobRequired: false,
          status: code,
          nextRoute: "/parental-consent",
          accessCode: code,
        };
      }
      if (code === "CONSENT_NOT_REQUIRED") {
        // The backend reports an adult account. Onboarding continues normally.
        return {
          guardianConsentRequired: false,
          ineligible: false,
          dobRequired: false,
          status: code,
          nextRoute: null,
          accessCode: null,
        };
      }
      if (code === "DOB_REQUIRED") {
        return {
          guardianConsentRequired: false,
          ineligible: false,
          dobRequired: true,
          status: code,
          nextRoute: null,
          accessCode: code,
        };
      }
      // A failed or unknown answer never counts as a pass. The caller keeps the
      // user on the current step and shows a retry message.
      throw err;
    }
  },

  /**
   * Retrieves current onboarding step via authoritative GET /api/onboarding/step endpoint.
   */
  async getOnboardingStep(): Promise<number> {
    try {
      const res = await apiClient.get("/api/onboarding/step");
      const raw = res.data || {};
      const step = raw.step ?? raw.onboardingStep ?? raw.data?.step;
      if (typeof step === "number") return step;
      const user = await this.getUserProfile();
      return user.onboardingStep || 1;
    } catch (err: any) {
      console.warn(`[USER SERVICE] getOnboardingStep failed:`, err?.message || err);
      return 1;
    }
  },

  /**
   * Updates onboarding step via authoritative POST /api/onboarding/step endpoint.
   */
  async updateOnboardingStep(step: number): Promise<User> {
    try {
      await apiClient.post("/api/onboarding/step", { step });
    } catch (err: any) {
      // A 5xx or network failure must stop here: do not advance the step and
      // do not call the profile update behind the user's back.
      if (isOnboardingServerError(err) || isOnboardingNetworkError(err)) {
        throw new Error(getOnboardingErrorMessage(err));
      }
      console.warn("[USER SERVICE] updateOnboardingStep POST /api/onboarding/step failed:", err);
    }
    return this.updateProfile({ onboardingStep: step, step });
  },

  /**
   * Freezes streak for N days via authoritative POST /api/freeze endpoint.
   */
  async freezeStreak(days: number): Promise<User> {
    try {
      const res = await apiClient.post("/api/freeze", { days });
      const rawData = res.data || {};
      const updatedUser = rawData.user || rawData.profile || rawData.data?.user || rawData.data?.profile || rawData;
      return normalizeUser(updatedUser, useStore.getState().user || undefined);
    } catch (err: any) {
      console.warn("[USER SERVICE] POST /api/freeze failed:", err?.message || err);
      const freezeUntil = new Date();
      freezeUntil.setDate(freezeUntil.getDate() + days);
      const freezeUntilIso = freezeUntil.toISOString();
      const currentUser = useStore.getState().user;
      const currentCredits = typeof currentUser?.freeze_count === "number"
        ? currentUser.freeze_count
        : typeof currentUser?.freezeCount === "number"
        ? currentUser.freezeCount
        : 1;
      const newCredits = Math.max(0, currentCredits - 1);
      return this.updateProfile({ 
        freezeUntil: freezeUntilIso,
        freeze_until: freezeUntilIso,
        isFrozen: true,
        is_frozen: true,
        freezeCount: newCredits,
        freeze_count: newCredits,
      });
    }
  },

  /**
   * Resets progress via authoritative POST /api/reset endpoint.
   */
  async resetProgress(): Promise<void> {
    try {
      await apiClient.post("/api/reset");
    } catch (err: any) {
      console.warn("[USER SERVICE] POST /api/reset failed:", err?.message || err);
      await this.updateProfile({ xp: 0, level: 1, streak: 0, currentStreak: 0 });
    }
  },

  /**
   * Deletes user account.
   */
  async deleteAccount(): Promise<void> {
    const fbUser = auth.currentUser;
    if (!fbUser) {
      throw new Error("Not authenticated");
    }

    await apiClient.delete("/api/user");
    await fbUser.delete();
  },

  /**
   * Equips a title using the backend's authoritative POST /api/titles/equip (or fallback POST /api/title/equip).
   */
  async equipTitle(title: string): Promise<{
    success: boolean;
    title: string;
    currentTitle: string;
    equippedTitle: string;
    activeTitle: string;
    raw: any;
  }> {
    const fbUser = auth.currentUser || useStore.getState().firebaseUser;
    if (!fbUser) throw new Error("Not authenticated");

    const normalizedTitle = normalizeTitleUpper(title);
    let responseData: any = null;

    const payload = {
      title: normalizedTitle,
      id: normalizedTitle,
      titleId: normalizedTitle,
    };

    try {
      const res = await apiClient.post("/api/titles/equip", payload);
      responseData = res.data;
    } catch (err: any) {
      if (err?.response?.status === 404) {
        // Fallback to singular endpoint if plural doesn't exist
        const fallback = await apiClient.post("/api/title/equip", payload);
        responseData = fallback.data;
      } else {
        throw err;
      }
    }

    const confirmedTitle =
      normalizeTitleUpper(responseData?.title) ||
      normalizeTitleUpper(responseData?.currentTitle) ||
      normalizeTitleUpper(responseData?.equippedTitle) ||
      normalizeTitleUpper(responseData?.activeTitle) ||
      normalizeTitleUpper(responseData?.data?.title) ||
      normalizeTitleUpper(responseData?.data?.currentTitle) ||
      normalizeTitleUpper(responseData?.data?.equippedTitle) ||
      normalizedTitle;

    return {
      success: true,
      title: confirmedTitle,
      currentTitle: confirmedTitle,
      equippedTitle: confirmedTitle,
      activeTitle: confirmedTitle,
      raw: responseData,
    };
  },

  /**
   * Fetches authoritative user titles and catalog status via GET /api/titles (or GET /api/title).
   */
  async getUserTitles(): Promise<{
    currentTitle?: string;
    activeTitle?: string;
    equippedTitle?: string;
    unlockedTitles: string[];
    titles: UserTitleModel[];
  }> {
    const fbUser = auth.currentUser || useStore.getState().firebaseUser;
    if (!fbUser) throw new Error("Not authenticated");

    let rawData: any = null;
    try {
      const res = await apiClient.get("/api/titles");
      rawData = res.data;
    } catch (err: any) {
      if (err?.response?.status === 404) {
        const fallback = await apiClient.get("/api/title");
        rawData = fallback.data;
      } else {
        throw err;
      }
    }

    const dataObj = rawData?.data || rawData || {};
    const rawList = Array.isArray(rawData)
      ? rawData
      : Array.isArray(dataObj?.titles)
      ? dataObj.titles
      : Array.isArray(dataObj?.unlockedTitles)
      ? dataObj.unlockedTitles
      : Array.isArray(dataObj)
      ? dataObj
      : [];

    const normalizedTitles: UserTitleModel[] = rawList
      .map(normalizeTitleItem)
      .filter((t): t is UserTitleModel => t !== null);

    const explicitUnlocked =
      dataObj?.unlockedTitles ||
      dataObj?.unlocked_titles ||
      dataObj?.unlocked ||
      dataObj?.earnedTitles ||
      dataObj?.userTitles;

    const unlockedSet = new Set<string>();
    if (Array.isArray(explicitUnlocked)) {
      explicitUnlocked.forEach((t: any) => {
        const norm = normalizeTitleUpper(t);
        if (norm) unlockedSet.add(norm);
      });
    }

    normalizedTitles.forEach((t) => {
      if (t.isCurrent || t.unlockedAt) {
        unlockedSet.add(t.title);
      }
    });

    const equipped =
      normalizeTitleUpper(dataObj?.equippedTitle) ||
      normalizeTitleUpper(dataObj?.equipped_title) ||
      normalizeTitleUpper(dataObj?.currentTitle) ||
      normalizeTitleUpper(dataObj?.current_title) ||
      normalizeTitleUpper(dataObj?.activeTitle) ||
      normalizedTitles.find((t) => t.isCurrent)?.title ||
      "";

    if (equipped) {
      unlockedSet.add(equipped);
    }

    return {
      currentTitle: equipped || undefined,
      activeTitle: equipped || undefined,
      equippedTitle: equipped || undefined,
      unlockedTitles: Array.from(unlockedSet),
      titles: normalizedTitles,
    };
  },
};
