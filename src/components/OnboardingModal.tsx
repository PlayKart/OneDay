import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useStore } from '../store/useStore';
import { User } from '../types';
import { userService } from '../services/userService';
import { toast } from 'react-hot-toast';
import { VALID_GENDERS, normalizeGenderValue, countWords, getOnboardingStatus, resolveOnboardingStatus } from '../utils';
import { IMPROVEMENT_FOCUS_OPTIONS, normalizeImprovementFocusKey } from '../constants/improvementFocus';
import { buildOnboardingPayload } from '../utils/onboardingPayload';
import { getHobbiesValidationError, MAX_HOBBIES } from '../utils/hobbyValidation';
import { DOB_INVALID_MESSAGE, isPossibleDobDate, getDobFieldError } from '../utils/dobValidation';
import { OnboardingTransition, TransitionVariant, TransitionStatus } from './OnboardingTransition';
import { ParentalConsentGate } from './parental/ParentalConsentGate';
import { Under18ConfirmDialog } from './parental/Under18ConfirmDialog';
import { MinorDobConsentFlow } from './parental/MinorDobConsentFlow';
import { MAX_SUPPORTED_AGE, MINIMUM_AGE, ADULT_AGE } from '../constants/parental';
import { dobChangedToMinor } from '../utils/parentConsent';
import { getConsentErrorMessage } from '../api/parental';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { colors } from './ui/tokens';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Check } from '@phosphor-icons/react';
import { MonolithLogo } from './MonolithLogo';

const HOBBIES_LIST = [
  "Reading", "Coding", "Fitness", "Writing", "Meditation", 
  "Photography", "Gaming", "Hiking", "Cooking", "Music", 
  "Art", "Traveling", "Investing", "Running", "Yoga", 
  "Chess", "Cycling", "Swimming", "Languages", "Philosophy", 
  "Design", "Gardening", "Filmmaking", "Podcasting", "Surfing"
];

const OUTDOOR_SPORTS = [
  "Football", "Basketball", "Tennis", "Cricket", "Running", 
  "Cycling", "Swimming", "Surfing", "Golf", "Baseball", 
  "Rugby", "Volleyball", "Hiking", "Rock Climbing", "Skiing", 
  "Snowboarding", "Skateboarding", "Track & Field", "Rowing", "Sailing", 
  "Triathlon", "Mountain Biking", "Kayaking", "Equestrian", "Polo"
];

const INDOOR_SPORTS = [
  "Table Tennis", "Badminton", "Squash", "Fencing", "Billiards"
];

const ALL_SPORTS = [...OUTDOOR_SPORTS, ...INDOOR_SPORTS];

const GENDER_OPTIONS = [
  { id: "Male", label: "Male", iconKey: "Male", value: "Male" },
  { id: "Female", label: "Female", iconKey: "Female", value: "Female" },
  { id: "Prefer not to say", label: "Prefer not to say", iconKey: "Privacy", value: "Prefer not to say" },
  { id: "Other", label: "Other", iconKey: "Other", value: "Other" },
];

interface OnboardingModalProps {
  isOpen: boolean;
  onComplete: () => void;
  initialData?: any;
  isEditing?: boolean;
  transitionVariant?: TransitionVariant;
}

function parseStepNumber(val: any): number | null {
  if (typeof val === "number" && !isNaN(val) && val >= 1 && val <= 7) {
    return val;
  }
  if (typeof val === "string") {
    const parsed = parseInt(val, 10);
    if (!isNaN(parsed) && parsed >= 1 && parsed <= 7) {
      return parsed;
    }
  }
  return null;
}

function getInitialOnboardingStep(user: User | null, isEditing: boolean): number {
  if (isEditing) return 1;

  // 1. Backend value takes priority over localStorage
  const backendStep = parseStepNumber(user?.onboardingStep);
  if (backendStep !== null) {
    return backendStep;
  }

  // 2. localStorage temporary cache/fallback
  try {
    const saved = localStorage.getItem("oneday_onboarding_step");
    if (saved) {
      const trimmed = saved.trim();
      if (trimmed.startsWith("{")) {
        const parsed = JSON.parse(trimmed);
        const stepNum = parseStepNumber(parsed?.step);
        if (stepNum !== null) return stepNum;
      } else {
        const stepNum = parseStepNumber(trimmed);
        if (stepNum !== null) return stepNum;
      }
    }
  } catch (e) {
    console.warn("[Onboarding] Error reading saved step:", e);
  }

  // 3. Default fallback
  return 1;
}

function getSavedDraftData(isEditing: boolean) {
  if (isEditing) return null;
  try {
    const raw = localStorage.getItem("oneday_onboarding_data");
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.warn("[Onboarding] Error reading saved draft data:", e);
  }
  return null;
}

function FinishMoment({ name, reduceMotion, vibrate, onComplete }: { name: string; reduceMotion: boolean; vibrate: (ms?: number) => void; onComplete: () => void }) {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    vibrate(12);
    const t1 = setTimeout(() => setPhase(1), reduceMotion ? 80 : 500);
    const t2 = setTimeout(() => setPhase(2), reduceMotion ? 160 : 1000);
    const t3 = setTimeout(() => onComplete(), reduceMotion ? 700 : 1600);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduceMotion ? 0.15 : 0.3 }}
      onClick={onComplete}
      className="absolute inset-0 z-50 bg-bg flex flex-col items-center justify-center cursor-pointer px-6"
    >
      <div className="flex flex-col items-center gap-6">
        <motion.div
          aria-hidden="true"
          className="relative w-3 h-[72px] bg-text/90 overflow-hidden"
          style={{ clipPath: "polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 0 100%)" }}
          animate={{ opacity: phase >= 2 ? 0 : 1 }}
          transition={{ duration: 0.3 }}
        >
          <motion.div
            className="absolute bottom-0 left-0 right-0"
            initial={{ height: "0%", backgroundColor: colors.accent }}
            animate={{
              height: "100%",
              backgroundColor: phase >= 1 ? colors.text : colors.accent,
            }}
            transition={reduceMotion ? { duration: 0.2 } : { duration: phase >= 1 ? 0.3 : 0.5, ease: "easeOut" }}
          />
        </motion.div>

        <AnimatePresence>
          {phase >= 2 && (
            <motion.div
              initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              className="flex flex-col items-center gap-2 text-center"
            >
              <MonolithLogo size={64} />
              <h1 className="text-40 font-semibold leading-tight text-text">Day 1</h1>
              <p className="text-17 text-secondary">{name}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

export function OnboardingModal({ isOpen, onComplete, initialData, isEditing = false, transitionVariant = "calibrating" }: OnboardingModalProps) {
  const { user, firebaseUser, refreshFromBackend } = useStore();
  const [activeVariant, setActiveVariant] = useState<TransitionVariant>(transitionVariant);
  const submittingRef = useRef<boolean>(false);

  const draftData = useMemo(() => getSavedDraftData(isEditing), [isEditing]);

  const [step, setStep] = useState<number>(() => getInitialOnboardingStep(user, isEditing));
  const totalSteps = 7;
  const reduceMotion = useReducedMotion();
  const [direction, setDirection] = useState<number>(1);

  const vibrate = (ms: number = 10) => {
    if (reduceMotion) return;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(ms);
      }
    } catch (_) {}
  };

  // Track if backend step has synced
  const hasSyncedBackendStep = React.useRef<boolean>(parseStepNumber(user?.onboardingStep) !== null);

  // Initialize DOB fields from any saved DOB value
  useEffect(() => {
    if (!dob) return;
    const parts = dob.split(/[-/]/);
    if (parts.length === 3) {
      let y: string, m: string, d: string;
      if (parts[0].length === 4) { [y, m, d] = parts; } else { [m, d, y] = parts; }
      setDobDay((prev) => (prev ? prev : String(parseInt(d, 10) || "")));
      setDobMonth((prev) => (prev ? prev : String(parseInt(m, 10) || "")));
      setDobYear((prev) => (prev ? prev : String(parseInt(y, 10) || "")));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync step from backend user if backend step becomes available or updates
  useEffect(() => {
    if (isEditing) return;

    const backendStep = parseStepNumber(user?.onboardingStep);
    if (backendStep !== null) {
      if (!hasSyncedBackendStep.current || backendStep > step) {
        setStep(backendStep);
        hasSyncedBackendStep.current = true;
        try {
          localStorage.setItem("oneday_onboarding_step", JSON.stringify({ step: backendStep }));
        } catch (_) {}
      }
    }
  }, [user?.onboardingStep, isEditing]);

  // Form state initialized with draftData fallback, initialData, or user
  const [name, setName] = useState(draftData?.name || initialData?.name || user?.name || "");
  const [dob, setDob] = useState(draftData?.dob || initialData?.dob || "");
  const [dobDay, setDobDay] = useState("");
  const [dobMonth, setDobMonth] = useState("");
  const [dobYear, setDobYear] = useState("");
  const dobDayRef = useRef<HTMLInputElement>(null);
  const dobMonthRef = useRef<HTMLInputElement>(null);
  const dobYearRef = useRef<HTMLInputElement>(null);
  const [editOriginalDob, setEditOriginalDob] = useState("");
  const [gender, setGender] = useState<string>(() => 
    normalizeGenderValue(draftData?.gender || initialData?.gender || user?.gender)
  );
  const [hobbies, setHobbies] = useState<string[]>(draftData?.hobbies || initialData?.hobbies || []);
  const [hobbySearch, setHobbySearch] = useState("");
  const [customHobbyInput, setCustomHobbyInput] = useState("");
  const [sports, setSports] = useState<string[]>(draftData?.favouriteSports || draftData?.sports || initialData?.favouriteSports || initialData?.sports || []);
  const [sportSearch, setSportSearch] = useState("");
  const [improvementFocus, setImprovementFocus] = useState<string[]>(() => {
    const raw =
      draftData?.improvement_focus ||
      draftData?.improvementFocus ||
      initialData?.improvement_focus ||
      initialData?.improvementFocus ||
      user?.improvement_focus ||
      user?.improvementFocus ||
      [];
    return Array.isArray(raw)
      ? raw.map((s: string) => normalizeImprovementFocusKey(String(s))).filter(Boolean)
      : [];
  });
  const [improvementFocusOther, setImprovementFocusOther] = useState<string>(() => {
    return (
      draftData?.improvement_focus_other ||
      draftData?.improvementFocusOther ||
      initialData?.improvement_focus_other ||
      initialData?.improvementFocusOther ||
      user?.improvement_focus_other ||
      user?.improvementFocusOther ||
      ""
    );
  });
  const [improvementValidationError, setImprovementValidationError] = useState<string | null>(null);

  const [whyOneday, setWhyOneday] = useState<string>(() => {
    return (
      draftData?.why_oneday ||
      draftData?.whyOneday ||
      draftData?.reasonForJoining ||
      draftData?.reason ||
      initialData?.why_oneday ||
      initialData?.whyOneday ||
      initialData?.reasonForJoining ||
      initialData?.reason ||
      user?.why_oneday ||
      user?.whyOneday ||
      user?.reasonForJoining ||
      ""
    );
  });
  // Parental consent gate (10–17): shown after a valid DOB and before step 3.
  // It never changes the seven-step numbering; the step counter stays on 2.
  const [consentGateOpen, setConsentGateOpen] = useState(false);
  const [checkingEligibility, setCheckingEligibility] = useState(false);
  const [consentApproved, setConsentApproved] = useState(false);

  // Under-18 confirmation before a date of birth is saved from either flow.
  const [under18Confirm, setUnder18Confirm] = useState<"onboarding" | "edit" | null>(null);
  const [savingMinorDob, setSavingMinorDob] = useState(false);
  const [dobSaveError, setDobSaveError] = useState<string | null>(null);
  const [consentFlowOpen, setConsentFlowOpen] = useState(false);

  const [isCompletedState, setIsCompletedState] = useState(false);
  const [transitionStatus, setTransitionStatus] = useState<TransitionStatus>("syncing");
  const [transitionError, setTransitionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Real-time character count for Why OneDay question
  const nonSpaceCharCount = useMemo(() => whyOneday.replace(/\s/g, '').length, [whyOneday]);
  const totalCharCount = useMemo(() => whyOneday.length, [whyOneday]);

  // Re-sync form fields whenever modal opens in edit mode or initialData/user changes
  useEffect(() => {
    if (isOpen && isEditing) {
      setStep(1);
      setIsCompletedState(false);
      setSaving(false);
      const src = initialData || user;
      if (src) {
        const originalDob = src.dob || src.date_of_birth || src.dateOfBirth || "";
        setName(src.name || "");
        setDob(originalDob);
        if (originalDob) {
          const parts = originalDob.split(/[-/]/);
          if (parts.length === 3) {
            let y: string, m: string, d: string;
            if (parts[0].length === 4) { [y, m, d] = parts; } else { [m, d, y] = parts; }
            setDobDay(String(parseInt(d, 10) || ""));
            setDobMonth(String(parseInt(m, 10) || ""));
            setDobYear(String(parseInt(y, 10) || ""));
          }
        } else {
          setDobDay("");
          setDobMonth("");
          setDobYear("");
        }
        setEditOriginalDob(originalDob);
        setUnder18Confirm(null);
        setDobSaveError(null);
        setConsentFlowOpen(false);
        setGender(normalizeGenderValue(src.gender));
        setHobbies(Array.isArray(src.hobbies) ? src.hobbies : []);
        setSports(
          Array.isArray(src.favouriteSports)
            ? src.favouriteSports
            : Array.isArray(src.sports)
            ? src.sports
            : []
        );
        const rawFocus = src.improvement_focus || src.improvementFocus || [];
        setImprovementFocus(
          Array.isArray(rawFocus)
            ? rawFocus.map((s: string) => normalizeImprovementFocusKey(String(s))).filter(Boolean)
            : []
        );
        setImprovementFocusOther(
          src.improvement_focus_other || src.improvementFocusOther || ""
        );
        setWhyOneday(
          src.why_oneday ||
          src.whyOneday ||
          src.reasonForJoining ||
          src.reason ||
          ""
        );
      }
    }
  }, [isOpen, isEditing, initialData, user]);

  // Save current step to localStorage
  useEffect(() => {
    if (!isEditing && step >= 1 && step <= totalSteps) {
      try {
        localStorage.setItem("oneday_onboarding_step", JSON.stringify({ step }));
      } catch (e) {
        console.warn("[Onboarding] Failed to save step to localStorage:", e);
      }
    }
  }, [step, isEditing, totalSteps]);

  // Save form state draft to localStorage
  useEffect(() => {
    if (!isEditing) {
      try {
        localStorage.setItem("oneday_onboarding_data", JSON.stringify({
          name,
          dob,
          gender,
          hobbies,
          favouriteSports: sports,
          improvement_focus: improvementFocus,
          improvement_focus_other: improvementFocusOther,
          why_oneday: whyOneday,
          whyOneday: whyOneday,
          reasonForJoining: whyOneday,
        }));
      } catch (e) {
        console.warn("[Onboarding] Failed to save draft data to localStorage:", e);
      }
    }
  }, [name, dob, gender, hobbies, sports, improvementFocus, improvementFocusOther, whyOneday, isEditing]);

  // Accurate calendar-aware age calculation considering exact birthday occurrence this year
  const age = useMemo(() => {
    if (!dob || typeof dob !== "string") return null;
    const trimmed = dob.trim();
    if (!trimmed) return null;

    let birthYear: number;
    let birthMonth: number; // 0-indexed: 0 = Jan, 11 = Dec
    let birthDay: number;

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
    if (birthMonth < 0 || birthMonth > 11 || birthDay < 1 || birthDay > 31) return null;

    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth();
    const currentDay = today.getDate();

    let calculatedAge = currentYear - birthYear;
    // If birthday hasn't occurred yet in the current year, decrement age by 1
    if (currentMonth < birthMonth || (currentMonth === birthMonth && currentDay < birthDay)) {
      calculatedAge--;
    }

    return isNaN(calculatedAge) || calculatedAge < 0 ? null : calculatedAge;
  }, [dob]);

  // Specific user-facing validation message for Date of Birth
  // "That date doesn't exist. Check the day and month."
  const dobFieldError = useMemo(() => getDobFieldError(dobDay, dobMonth, dobYear), [dobDay, dobMonth, dobYear]);
  const dobValidationError = useMemo(() => {
    if (!dob) return null;
    if (age === null) {
      return DOB_INVALID_MESSAGE;
    }
    if (age < MINIMUM_AGE) {
      return `OneDay is for ages ${MINIMUM_AGE} and older. Enter the correct date of birth to continue.`;
    }
    // The backend supports ages up to 100 and stays authoritative; this bound
    // only rejects obvious typos instead of rejecting valid adults.
    if (age > MAX_SUPPORTED_AGE) {
      return `Enter a date of birth less than ${MAX_SUPPORTED_AGE} years ago.`;
    }
    return null;
  }, [dob, age]);

  if (!isOpen) return null;

  // Real-time validation per step (Exactly 7 Steps)
  const validateStep = (currentStep: number) => {
    switch (currentStep) {
      case 1:
        return name.trim().length >= 2;
      case 2:
        return Boolean(dob && age !== null && age >= MINIMUM_AGE && age <= MAX_SUPPORTED_AGE);
      case 3:
        return VALID_GENDERS.includes(gender as any);
      case 4:
        // Optional step, but the backend rejects exactly one selection
        return getHobbiesValidationError(hobbies) === null;
      case 5:
        // Optional step but has a limit
        return sports.length <= 5;
      case 6: {
        if (!improvementFocus || improvementFocus.length === 0) {
          return false;
        }
        const hasSomethingElse = improvementFocus.includes("something_else") || improvementFocus.includes("other");
        if (hasSomethingElse && !improvementFocusOther.trim()) {
          return false;
        }
        return true;
      }
      case 7: {
        const nonSpaceCount = (whyOneday || "").replace(/\s/g, '').length;
        const totalCount = (whyOneday || "").length;
        return nonSpaceCount >= 5 && totalCount <= 500;
      }
      default:
        return true;
    }
  };

  const updateAndSaveStep = (nextStep: number) => {
    if (nextStep < 1 || nextStep > totalSteps) return;
    setStep(nextStep);
    if (!isEditing) {
      try {
        localStorage.setItem("oneday_onboarding_step", JSON.stringify({ step: nextStep }));
      } catch (e) {
        console.warn("[Onboarding] Failed to save step to localStorage:", e);
      }
    }
  };

  const toggleImprovementFocus = (id: string) => {
    vibrate(8);
    const canonicalId = normalizeImprovementFocusKey(id);
    setImprovementValidationError(null);
    if (improvementFocus.includes(canonicalId)) {
      setImprovementFocus(improvementFocus.filter(item => item !== canonicalId));
      if (canonicalId === "something_else" || canonicalId === "other") {
        setImprovementFocusOther("");
      }
    } else {
      setImprovementFocus([...improvementFocus, canonicalId]);
    }
  };

  /**
   * Ask the backend about the name and date of birth entered so far.
   *
   * The backend decides the age band and the access path. A 10–17 account opens
   * the guardian gate; a below-10 account opens the gate's ineligible screen; an
   * adult continues with the remaining steps. A failed answer keeps the user on
   * this step and never counts as a pass.
   */
  const runEligibilityCheck = async (): Promise<boolean> => {
    if (checkingEligibility) return false;
    setCheckingEligibility(true);
    try {
      const decision = await userService.checkOnboardingEligibility({
        fullName: name,
        dob,
      });
      if (
        decision.guardianConsentRequired ||
        decision.ineligible ||
        decision.dobRequired
      ) {
        // The gate re-reads the backend status and shows the matching screen,
        // including the under-10 block and the missing-DOB form.
        setConsentGateOpen(true);
        return false;
      }
      return true;
    } catch (err: any) {
      const message =
        err?.response?.data?.error?.message ||
        err?.response?.data?.message ||
        "We couldn't check your account. Check your connection and try again.";
      toast.error(message);
      return false;
    } finally {
      setCheckingEligibility(false);
    }
  };

  const handleNext = async () => {
    setDirection(1);
    if (!validateStep(step)) {
      if (step === 1) toast.error("Enter at least 2 characters for your name.");
      if (step === 2) {
        if (!dobDay || !dobMonth || !dobYear) {
          toast.error("Enter your date of birth to continue.");
        } else if (dobFieldError) {
          toast.error(dobFieldError);
        } else if (!dob) {
          toast.error(DOB_INVALID_MESSAGE);
        } else if (age === null || age < MINIMUM_AGE) {
          toast.error(`OneDay is for ages ${MINIMUM_AGE} and older. Enter the correct date of birth to continue.`);
        } else if (age > MAX_SUPPORTED_AGE) {
          toast.error(`Enter a date of birth less than ${MAX_SUPPORTED_AGE} years ago.`);
        } else {
          toast.error("Enter a valid date of birth.");
        }
      }
      if (step === 3) toast.error("Choose one option to continue.");
      if (step === 4) {
        const hobbiesError = getHobbiesValidationError(hobbies);
        if (hobbiesError) toast.error(hobbiesError);
      }
      if (step === 5) toast.error("Choose up to 5 sports.");
      if (step === 6) {
        const hasSomethingElse = improvementFocus.includes("something_else") || improvementFocus.includes("other");
        if (!improvementFocus || improvementFocus.length === 0) {
          setImprovementValidationError("Choose at least one area to continue.");
          toast.error("Choose at least one area to continue.");
        } else if (hasSomethingElse && !improvementFocusOther.trim()) {
          setImprovementValidationError("Tell us what you want to improve.");
          toast.error("Tell us what you want to improve.");
        }
      }
      if (step === 7) {
        const nonSpaceCount = whyOneday.replace(/\s/g, '').length;
        const totalCount = whyOneday.length;
        if (nonSpaceCount < 5) {
          toast.error("Write at least 5 characters to continue.");
        } else if (totalCount > 500) {
          toast.error("Keep your answer under 500 characters.");
        }
      }
      return;
    }

    setImprovementValidationError(null);

    // After name and date of birth, the backend decides the next path. This runs
    // for every new account, so the frontend never guesses who is a minor.
    if (step === 2 && !isEditing && !consentApproved) {
      if (age !== null && age < ADULT_AGE) {
        setUnder18Confirm("onboarding");
        return;
      }
      const canContinue = await runEligibilityCheck();
      if (!canContinue) return;
    }

    if (step < totalSteps) {
      updateAndSaveStep(step + 1);
    } else {
      handleFinish();
    }
  };

  const handleSkip = () => {
    // Clear field on skip if user wants
    if (step === 4) {
      setHobbies([]);
    } else if (step === 5) {
      setSports([]);
    }

    if (step < totalSteps) {
      updateAndSaveStep(step + 1);
    } else {
      handleFinish();
    }
  };

  const handleBack = () => {
    setDirection(-1);
    if (step > 1) {
      updateAndSaveStep(step - 1);
    }
  };

  const executeOnboardingPersistence = async (cleanWhyOneday: string, finalGender: string) => {
    // In-flight guard: prevent multiple concurrent onboarding completion requests
    if (submittingRef.current || saving) {
      console.log("[ONBOARDING] submit already in progress");
      return;
    }

    submittingRef.current = true;
    vibrate(12);
    setSaving(true);
    setTransitionStatus("syncing");
    setTransitionError(null);
    setIsCompletedState(true);

    console.log("[ONBOARDING] submit started");

    try {
      const hasSomethingElse = improvementFocus.some(
        (v) => v === "something_else" || v === "other"
      );
      const canonicalImprovementFocus = improvementFocus
        .map((v) => normalizeImprovementFocusKey(v))
        .filter(Boolean);

      const cleanOther = hasSomethingElse ? improvementFocusOther.trim() : "";

      const payload = buildOnboardingPayload({
        name,
        dob,
        age,
        gender: finalGender,
        hobbies,
        sports,
        improvementFocus: canonicalImprovementFocus,
        improvementFocusOther: cleanOther,
        whyOneday: cleanWhyOneday,
      });

      // 1. Submit final onboarding to backend (calls POST /api/onboarding)
      const updatedUser = await userService.updateProfile(payload);

      // 2. Authoritatively hydrate Zustand store with backend response
      useStore.setState({
        user: updatedUser,
        profileSynced: true,
        loading: false,
        backendError: null,
      });

      console.log("[ONBOARDING] backend success");

      // 3. Remove local draft storage keys on success
      if (!isEditing) {
        try {
          localStorage.removeItem("oneday_onboarding_step");
          localStorage.removeItem("oneday_onboarding_data");
        } catch (_) {}
      }

      setTransitionStatus("success");
      setTransitionError(null);
    } catch (e: any) {
      console.error("[ONBOARDING] backend failure", e);
      const errorMessage =
        "We couldn't save your profile. Check your connection and try again.";

      setTransitionError(errorMessage);
      setTransitionStatus("error");
      toast.error(errorMessage);
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  const handleUnder18Continue = async () => {
    if (under18Confirm === "onboarding") {
      setUnder18Confirm(null);
      const canContinue = await runEligibilityCheck();
      if (!canContinue) return;
      if (step < totalSteps) {
        updateAndSaveStep(step + 1);
      } else {
        await handleFinish();
      }
      return;
    }
    if (under18Confirm !== "edit" || savingMinorDob) return;
    setSavingMinorDob(true);
    setDobSaveError(null);
    try {
      // Wait for the backend to confirm the new date of birth before showing
      // the guardian email form. A 202 or any error does not open the form.
      await userService.correctDateOfBirth(dob.trim());
      await refreshFromBackend();
      setUnder18Confirm(null);
      setConsentFlowOpen(true);
    } catch (err: any) {
      const message = getConsentErrorMessage(err);
      setDobSaveError(message);
      toast.error(message);
    } finally {
      setSavingMinorDob(false);
    }
  };

  const handleFinish = async () => {
    if (isEditing && !consentFlowOpen && dobChangedToMinor(dob, editOriginalDob)) {
      setUnder18Confirm("edit");
      return;
    }

    const finalGender = normalizeGenderValue(gender);
    if (!VALID_GENDERS.includes(finalGender as any)) {
      toast.error("Choose one option to continue.");
      return;
    }

    const cleanWhyOneday = (whyOneday || "").trim();
    const nonSpaceCount = cleanWhyOneday.replace(/\s/g, '').length;
    const totalCount = cleanWhyOneday.length;

    if (nonSpaceCount < 5) {
      toast.error("Write at least 5 characters to continue.");
      return;
    }

    if (totalCount > 500) {
      toast.error("Keep your answer under 500 characters.");
      return;
    }

    await executeOnboardingPersistence(cleanWhyOneday, finalGender);
  };

  const toggleHobby = (hobby: string) => {
    vibrate(8);
    if (hobbies.includes(hobby)) {
      setHobbies(hobbies.filter(h => h !== hobby));
    } else {
      if (hobbies.length >= MAX_HOBBIES) {
        toast.error("Choose up to 10 hobbies.");
        return;
      }
      setHobbies([...hobbies, hobby]);
    }
  };

  const toggleSport = (sport: string) => {
    vibrate(8);
    if (sports.includes(sport)) {
      setSports(sports.filter(s => s !== sport));
    } else {
      if (sports.length >= 5) {
        toast.error("Choose up to 5 sports.");
        return;
      }
      setSports([...sports, sport]);
    }
  };

  const rebuildDob = (d: string, m: string, y: string) => {
    if (d && m && y && y.length === 4 && isPossibleDobDate(d, m, y)) {
      setDob(`${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`);
    } else {
      setDob("");
    }
  };

  const sanitizeDobDigits = (value: string, max: number) =>
    value.replace(/\D/g, "").slice(0, max);

  const handleDobDayChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = sanitizeDobDigits(e.target.value, 2);
    setDobDay(v);
    if (v.length === 2) dobMonthRef.current?.focus();
    rebuildDob(v, dobMonth, dobYear);
  };
  const handleDobMonthChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = sanitizeDobDigits(e.target.value, 2);
    setDobMonth(v);
    if (v.length === 2) dobYearRef.current?.focus();
    rebuildDob(dobDay, v, dobYear);
  };
  const handleDobYearChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = sanitizeDobDigits(e.target.value, 4);
    setDobYear(v);
    rebuildDob(dobDay, dobMonth, v);
  };

  const handleDobMonthKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && dobMonth === "") {
      e.preventDefault();
      dobDayRef.current?.focus();
    }
  };
  const handleDobYearKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && dobYear === "") {
      e.preventDefault();
      dobMonthRef.current?.focus();
    }
  };



  const filteredHobbies = HOBBIES_LIST.filter(h => h.toLowerCase().includes(hobbySearch.toLowerCase()));
  const filteredSports = ALL_SPORTS.filter(s => s.toLowerCase().includes(sportSearch.toLowerCase()));
  return (
    <div className="fixed inset-0 z-[250] flex items-stretch sm:items-center justify-center bg-bg/90 backdrop-blur-md sm:p-4">
      <div className="relative w-full h-[100dvh] sm:h-auto sm:min-h-[560px] sm:max-h-[90dvh] sm:max-w-lg bg-bg sm:bg-surface sm:border sm:border-line sm:rounded-sheet flex flex-col overflow-hidden text-text">

        {consentGateOpen && !isCompletedState && (
          <ParentalConsentGate
            dob={dob}
            onBack={() => setConsentGateOpen(false)}
            onApproved={() => {
              setConsentApproved(true);
              setConsentGateOpen(false);
              updateAndSaveStep(3);
            }}
          />
        )}

        {under18Confirm && !isCompletedState && (
          <Under18ConfirmDialog
            onContinue={() => void handleUnder18Continue()}
            onCancel={() => {
              setUnder18Confirm(null);
              setDobSaveError(null);
            }}
            busy={under18Confirm === "edit" && savingMinorDob}
            error={under18Confirm === "edit" ? dobSaveError : null}
          />
        )}

        {consentFlowOpen && (
          <MinorDobConsentFlow
            dob={dob}
            childEmail={firebaseUser?.email || user?.email}
            accountId={firebaseUser?.uid}
            onDone={() => {
              setConsentFlowOpen(false);
              onComplete();
              void refreshFromBackend();
            }}
          />
        )}

        {isCompletedState ? (
          isEditing ? (
            <div className="flex-1 flex flex-col px-6 pt-10 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:p-8">
              <h2 className="text-28 font-semibold leading-tight text-text">Profile updated</h2>
              <p className="mt-3 text-15 text-secondary max-w-[65ch]">Your changes are saved.</p>
              <div className="mt-auto pt-8">
                <Button
                  size="lg"
                  fullWidth
                  onClick={() => {
                    onComplete();
                    refreshFromBackend();
                  }}
                >
                  Done
                </Button>
              </div>
            </div>
          ) : transitionStatus === "success" ? (
            <FinishMoment
              name={name || "there"}
              reduceMotion={!!reduceMotion}
              vibrate={vibrate}
              onComplete={onComplete}
            />
          ) : (
            <div className="absolute inset-0 z-50 bg-bg">
              <OnboardingTransition
                variant={activeVariant}
                status={transitionStatus}
                errorMessage={transitionError}
                userName={name || "there"}
                onRetry={() => {
                  const cleanWhy = (whyOneday || "").trim();
                  executeOnboardingPersistence(cleanWhy, gender);
                }}
                onComplete={() => {
                  onComplete();
                }}
              />
            </div>
          )
        ) : (
          <>
            <div className="flex flex-col flex-1 min-h-0 px-6 pt-6 sm:px-8 sm:pt-8">
              <div className="flex items-center gap-3 mb-6">
                <div
                  aria-hidden="true"
                  className="relative w-3 h-[72px] bg-text/90 overflow-hidden"
                  style={{ clipPath: "polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 0 100%)" }}
                >
                  <motion.div
                    className="absolute bottom-0 left-0 right-0 bg-accent"
                    initial={false}
                    animate={{ height: `${Math.min(100, (step / totalSteps) * 100)}%` }}
                    transition={reduceMotion ? { duration: 0.2 } : { type: "spring", stiffness: 220, damping: 24 }}
                  />
                </div>
                <span className="sr-only">Step {step} of {totalSteps}</span>
              </div>

              <div className="flex-1 flex flex-col justify-center min-h-0 overflow-y-auto">
                <AnimatePresence mode="wait" custom={direction}>
                  <motion.div
                    key={step}
                    custom={direction}
                    initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: direction > 0 ? 20 : -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: direction > 0 ? -20 : 20 }}
                    transition={reduceMotion ? { duration: 0.18 } : { type: "spring", stiffness: 320, damping: 30 }}
                    className="space-y-6"
                  >
                {step === 1 && (
                <div className="mt-6 space-y-6">
                  <div className="space-y-2">
                    <h2 className="text-28 font-semibold leading-tight text-text">What should we call you?</h2>
                    <p className="text-15 text-secondary max-w-[65ch]">This name shows on your profile.</p>
                  </div>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    autoFocus
                    aria-label="Your name"
                    className="w-full bg-transparent border-0 outline-none text-40 font-semibold text-text placeholder:text-secondary/60 caret-accent leading-tight"
                  />
                </div>
              )}

              {step === 2 && (
                <div className="mt-6 space-y-6">
                  <div className="space-y-2">
                    <h2 className="text-28 font-semibold leading-tight text-text">What's your date of birth?</h2>
                    <p className="text-15 text-secondary max-w-[65ch]">We use this to check which features apply to you.</p>
                  </div>
                  <div className="space-y-3">
                    <div className="flex gap-3">
                      <input
                        ref={dobDayRef}
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete="bday-day"
                        value={dobDay}
                        onChange={handleDobDayChange}
                        onInput={handleDobDayChange as any}
                        onPaste={(e) => { e.preventDefault(); const digits = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 2); setDobDay(digits); rebuildDob(digits, dobMonth, dobYear); }}
                        placeholder="Day"
                        aria-label="Day"
                        className="w-20 bg-surface border border-line rounded-control px-3 py-3 text-22 font-semibold text-text text-center outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
                      />
                      <input
                        ref={dobMonthRef}
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete="bday-month"
                        value={dobMonth}
                        onChange={handleDobMonthChange}
                        onInput={handleDobMonthChange as any}
                        onKeyDown={handleDobMonthKeyDown}
                        onPaste={(e) => { e.preventDefault(); const digits = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 2); setDobMonth(digits); rebuildDob(dobDay, digits, dobYear); }}
                        placeholder="Month"
                        aria-label="Month"
                        className="w-24 bg-surface border border-line rounded-control px-3 py-3 text-22 font-semibold text-text text-center outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
                      />
                      <input
                        ref={dobYearRef}
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete="bday-year"
                        value={dobYear}
                        onChange={handleDobYearChange}
                        onInput={handleDobYearChange as any}
                        onKeyDown={handleDobYearKeyDown}
                        onPaste={(e) => { e.preventDefault(); const digits = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 4); setDobYear(digits); rebuildDob(dobDay, dobMonth, digits); }}
                        placeholder="Year"
                        aria-label="Year"
                        className="flex-1 bg-surface border border-line rounded-control px-3 py-3 text-22 font-semibold text-text text-center outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
                      />
                    </div>
                    {(dobFieldError || dobValidationError) && (
                      <p className="text-15 text-error">{dobFieldError || dobValidationError}</p>
                    )}
                    <p className="text-15 text-secondary tabular-nums">
                      {age !== null ? `Age: ${age}` : "Age: not set"}
                    </p>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="mt-6 space-y-6">
                  <div className="space-y-2">
                    <h2 className="text-28 font-semibold leading-tight text-text">Good to meet you, {name || "there"}.</h2>
                    <p className="text-15 text-secondary max-w-[65ch]">Choose one option.</p>
                  </div>
                  <div className="space-y-2" role="radiogroup" aria-label="How do you identify?">
                    {GENDER_OPTIONS.map((opt) => {
                      const isSelected = gender === opt.id;
                      return (
                        <motion.button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => { vibrate(8); setGender(opt.id); }}
                          whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                          transition={{ type: "spring", stiffness: 400, damping: 25 }}
                          className={`w-full min-h-[56px] rounded-control border px-4 py-3 text-left text-17 flex items-center justify-between transition-colors duration-200 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                            isSelected
                              ? "border-accent bg-hover text-text"
                              : "border-line bg-bg text-secondary hover:bg-hover hover:text-text"
                          }`}
                        >
                          <span>{opt.label}</span>
                          {isSelected && <Check size={20} className="text-accent" weight="bold" />}
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="mt-6 space-y-5">
                  <div className="space-y-2">
                    <h2 className="text-28 font-semibold leading-tight text-text">What hobbies do you enjoy?</h2>
                    <p className="text-15 text-secondary max-w-[65ch]">
                      Choose 2 to 10 hobbies, or skip this step. You can change these later in Settings.
                    </p>
                    <p className="text-13 text-secondary tabular-nums">{hobbies.length} of {MAX_HOBBIES} selected</p>
                    {getHobbiesValidationError(hobbies) && (
                      <p role="alert" className="text-15 text-error">{getHobbiesValidationError(hobbies)}</p>
                    )}
                  </div>

                  <Input
                    aria-label="Search hobbies"
                    type="text"
                    value={hobbySearch}
                    onChange={(e) => setHobbySearch(e.target.value)}
                    placeholder="Search hobbies"
                  />

                  <div className="flex items-start gap-2">
                    <div className="flex-1">
                      <Input
                        aria-label="Add a custom hobby"
                        type="text"
                        value={customHobbyInput}
                        onChange={(e) => setCustomHobbyInput(e.target.value)}
                        placeholder="Add your own"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        const trimmed = customHobbyInput.trim();
                        if (!trimmed || hobbies.includes(trimmed)) return;
                        if (hobbies.length >= MAX_HOBBIES) {
                          toast.error("Choose up to 10 hobbies.");
                          return;
                        }
                        setHobbies([...hobbies, trimmed]);
                        setCustomHobbyInput("");
                      }}
                    >
                      Add
                    </Button>
                  </div>

                  <div className="max-h-52 overflow-y-auto flex flex-wrap gap-2 pr-1">
                    {filteredHobbies.map((hobby) => {
                      const isSelected = hobbies.includes(hobby);
                      return (
                        <button
                          key={hobby}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => toggleHobby(hobby)}
                          className={`min-h-[40px] px-3.5 rounded-full border text-13 font-medium transition-colors duration-200 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                            isSelected
                              ? "border-accent bg-hover text-text"
                              : "border-line bg-bg text-secondary hover:bg-hover hover:text-text"
                          }`}
                        >
                          {hobby}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {step === 5 && (
                <div className="mt-6 space-y-5">
                  <div className="space-y-2">
                    <h2 className="text-28 font-semibold leading-tight text-text">What sports do you like?</h2>
                    <p className="text-15 text-secondary max-w-[65ch]">
                      Choose up to 5 sports, or skip this step. You can change these later in Settings.
                    </p>
                    <p className="text-13 text-secondary tabular-nums">{sports.length} of 5 selected</p>
                  </div>

                  <Input
                    aria-label="Search sports"
                    type="text"
                    value={sportSearch}
                    onChange={(e) => setSportSearch(e.target.value)}
                    placeholder="Search sports"
                  />

                  <div className="max-h-60 overflow-y-auto flex flex-wrap gap-2 pr-1">
                    {filteredSports.map((sport) => {
                      const isSelected = sports.includes(sport);
                      return (
                        <button
                          key={sport}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => toggleSport(sport)}
                          className={`min-h-[40px] px-3.5 rounded-full border text-13 font-medium transition-colors duration-200 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                            isSelected
                              ? "border-accent bg-hover text-text"
                              : "border-line bg-bg text-secondary hover:bg-hover hover:text-text"
                          }`}
                        >
                          {sport}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {step === 6 && (
                <div className="mt-6 space-y-5">
                  <div className="space-y-2">
                    <h2 className="text-28 font-semibold leading-tight text-text">What do you want to improve?</h2>
                    <p className="text-15 text-secondary max-w-[65ch]">Choose one or more areas.</p>
                  </div>

                  <div className="space-y-2">
                    {IMPROVEMENT_FOCUS_OPTIONS.map((opt) => {
                      const isSelected = improvementFocus.includes(opt.id) || (opt.id === "something_else" && (improvementFocus.includes("something_else") || improvementFocus.includes("other")));
                      return (
                        <motion.button
                          key={opt.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => toggleImprovementFocus(opt.id)}
                          whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                          transition={{ type: "spring", stiffness: 400, damping: 25 }}
                          className={`w-full min-h-[56px] rounded-control border px-4 py-3 text-left text-17 flex items-center justify-between transition-colors duration-200 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                            isSelected
                              ? "border-accent bg-hover text-text"
                              : "border-line bg-bg text-secondary hover:bg-hover hover:text-text"
                          }`}
                        >
                          <span>{opt.label}</span>
                          {isSelected && <Check size={20} className="text-accent" weight="bold" />}
                        </motion.button>
                      );
                    })}
                  </div>

                  {(improvementFocus.includes("something_else") || improvementFocus.includes("other")) && (
                    <Input
                      label="Tell us what you want to improve"
                      type="text"
                      value={improvementFocusOther}
                      onChange={(e) => {
                        setImprovementFocusOther(e.target.value);
                        if (improvementValidationError) setImprovementValidationError(null);
                      }}
                      placeholder="Tell us what you want to improve"
                      autoFocus
                    />
                  )}

                  {improvementValidationError && (
                    <p role="alert" className="text-15 text-error">{improvementValidationError}</p>
                  )}
                </div>
              )}

              {step === 7 && (
                <div className="mt-6 space-y-5">
                  <div className="space-y-2">
                    <h2 className="text-28 font-semibold leading-tight text-text">Why did you choose OneDay?</h2>
                    <p className="text-15 text-secondary max-w-[65ch]">
                      Write at least 5 characters. You can use up to 500.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="why-oneday" className="block text-13 font-medium text-text">Your answer</label>
                    <textarea
                      id="why-oneday"
                      value={whyOneday}
                      onChange={(e) => setWhyOneday(e.target.value)}
                      rows={6}
                      placeholder="Write what you want to change and why."
                      className="w-full rounded-control border border-line bg-bg px-3 py-3 text-15 text-text placeholder:text-secondary outline-none transition-colors duration-200 ease-out focus:border-accent focus:ring-2 focus:ring-accent/30 resize-none leading-6"
                    />
                    <div className="flex items-start justify-between gap-3">
                      <p
                        role={nonSpaceCharCount > 0 && nonSpaceCharCount < 5 ? "alert" : undefined}
                        className={`text-13 ${totalCharCount > 500 ? "text-error" : nonSpaceCharCount > 0 && nonSpaceCharCount < 5 ? "text-error" : "text-secondary"}`}
                      >
                        {nonSpaceCharCount === 0
                          ? "Write at least 5 characters."
                          : nonSpaceCharCount < 5
                          ? `${5 - nonSpaceCharCount} more character${5 - nonSpaceCharCount === 1 ? "" : "s"} needed.`
                          : totalCharCount > 500
                          ? `Keep your answer under 500 characters. You are ${totalCharCount - 500} over.`
                          : "Good to go."}
                      </p>
                      <span className={`shrink-0 text-13 tabular-nums ${totalCharCount > 500 ? "text-error" : "text-secondary"}`}>
                        {totalCharCount} of 500
                      </span>
                    </div>
                  </div>
                </div>
              )}
                  </motion.div>
                </AnimatePresence>
            </div>
            </div>

            <div className="shrink-0 border-t border-line px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-4 sm:px-8 sm:pb-8 space-y-2">
              <Button
                type="button"
                size="lg"
                fullWidth
                onClick={handleNext}
                disabled={saving || checkingEligibility}
                isLoading={saving || checkingEligibility}
              >
                {step === totalSteps ? "Finish" : "Continue"}
              </Button>
              {(step > 1 || step === 4 || step === 5) && (
                <div className="flex items-center justify-between gap-2">
                  {step > 1 ? (
                    <Button type="button" variant="ghost" size="md" onClick={handleBack}>
                      Back
                    </Button>
                  ) : <span />}
                  {(step === 4 || step === 5) && (
                    <Button type="button" variant="ghost" size="md" onClick={handleSkip}>
                      Skip
                    </Button>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
