import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { signInWithPopup, GoogleAuthProvider, signInAnonymously } from "firebase/auth";
import { auth } from "../../lib/firebase";
import { useStore } from "../../store/useStore";
import {
  User,
  CircleNotch,
  Check,
  Fire,
  Snowflake,
  Brain,
  ChartBar,
  ArrowRight,
  CaretDown,
  List,
  X,
  InstagramLogo,
  EnvelopeSimple,
  Lightning,
  Shield,
  Star,
} from "@phosphor-icons/react";
import { toast } from "react-hot-toast";
import { MonolithLogo } from "../MonolithLogo";
import { ONEDAY_CONTACT } from "../../constants";
import { Button } from "../ui/Button";
import { useMagnetic } from "../../hooks/useMagnetic";
import { Reveal } from "../landing/LandingEffects";

const FAQS = [
  {
    question: "What makes OneDay different from standard habit trackers?",
    answer:
      "OneDay unites habit tracking, streak protection, progression tiers, and an AI Coach into a single cohesive system. It is designed for calm, sustained consistency rather than overwhelming notifications.",
  },
  {
    question: "How does the habit tracking system work?",
    answer:
      "Create habits tailored to your exact routine, choose weekly cadences, and check them off effortlessly. OneDay preserves your data locally and securely in sync with the cloud backend.",
  },
  {
    question: "What is the AI Coach?",
    answer:
      "The AI Coach analyzes your consistency patterns, missed days, and current goals to provide practical, non-judgmental guidance when discipline wavers.",
  },
  {
    question: "How do Streak Freezes protect my progress?",
    answer:
      "Streak Freezes shield your momentum during unavoidable disruptions like travel or illness. They protect your streak count without faking completion metrics.",
  },
  {
    question: "Can I use OneDay on mobile and desktop?",
    answer:
      "Yes. OneDay is engineered mobile-first with responsive layouts that adapt seamlessly to any device screen size.",
  },
];

const DAYS_OF_WEEK = [
  { id: "Mon", label: "Mon", short: "M", full: "Monday" },
  { id: "Tue", label: "Tue", short: "T", full: "Tuesday" },
  { id: "Wed", label: "Wed", short: "W", full: "Wednesday" },
  { id: "Thu", label: "Thu", short: "T", full: "Thursday" },
  { id: "Fri", label: "Fri", short: "F", full: "Friday" },
  { id: "Sat", label: "Sat", short: "S", full: "Saturday" },
  { id: "Sun", label: "Sun", short: "S", full: "Sunday" }
];

interface LandingScreenProps {
  onLoginSuccess?: () => void;
}

export function LandingScreen({ onLoginSuccess }: LandingScreenProps) {
  const headlineMag = useMagnetic<HTMLDivElement>(0.08);
  const startMag = useMagnetic<HTMLButtonElement>(0.25);
  const finalStartMag = useMagnetic<HTMLButtonElement>(0.25);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement | null>(null);

  // Interactive demo states for hero product preview card
  const [demoDone1, setDemoDone1] = useState(true);
  const [demoDone2, setDemoDone2] = useState(false);
  const [demoDone3, setDemoDone3] = useState(true);

  // Interactive Weekly Rhythm state for Cadence Simulator
  const [selectedDays, setSelectedDays] = useState<string[]>(["Mon", "Tue", "Wed", "Thu", "Fri"]);
  const [schedulePreset, setSchedulePreset] = useState<"weekdays" | "every_day" | "weekends" | "custom">("weekdays");

  const handlePresetClick = (preset: "weekdays" | "every_day" | "weekends") => {
    setSchedulePreset(preset);
    if (preset === "weekdays") {
      setSelectedDays(["Mon", "Tue", "Wed", "Thu", "Fri"]);
    } else if (preset === "every_day") {
      setSelectedDays(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    } else if (preset === "weekends") {
      setSelectedDays(["Sat", "Sun"]);
    }
  };

  const handleToggleDay = (dayId: string) => {
    const isSelected = selectedDays.includes(dayId);
    let nextDays: string[];
    if (isSelected) {
      if (selectedDays.length === 1) {
        toast("A routine requires at least one active day.");
        return;
      }
      nextDays = selectedDays.filter((d) => d !== dayId);
    } else {
      nextDays = [...selectedDays, dayId];
    }
    setSelectedDays(nextDays);

    const isWkdays = nextDays.length === 5 && ["Mon", "Tue", "Wed", "Thu", "Fri"].every((d) => nextDays.includes(d));
    const isEveryDay = nextDays.length === 7;
    const isWkends = nextDays.length === 2 && ["Sat", "Sun"].every((d) => nextDays.includes(d));

    if (isWkdays) setSchedulePreset("weekdays");
    else if (isEveryDay) setSchedulePreset("every_day");
    else if (isWkends) setSchedulePreset("weekends");
    else setSchedulePreset("custom");
  };

  const toggleFaq = (index: number) => {
    setOpenFaqIndex((prev) => (prev === index ? null : index));
  };

  const openAuthModal = () => {
    setIsChecked(false);
    setTermsAccepted(false);
    setShowAuthModal(true);
  };

  // The sign-in sheet owns the screen. Hide the page scrollbar behind it, so
  // the scrim covers the full width and the page cannot scroll underneath.
  useEffect(() => {
    if (!showAuthModal) return;
    const root = document.documentElement;
    root.classList.add("ol-modal-open");
    return () => root.classList.remove("ol-modal-open");
  }, [showAuthModal]);

  // Mobile menu: Escape closes, outside tap/click closes, and it always
  // closes when the viewport grows to the desktop breakpoint.
  useEffect(() => {
    if (!mobileMenuOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
        mobileMenuButtonRef.current?.focus();
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (mobileMenuRef.current?.contains(target)) return;
      if (mobileMenuButtonRef.current?.contains(target)) return;
      setMobileMenuOpen(false);
    };
    const mql = window.matchMedia("(min-width: 768px)");
    const handleBreakpoint = () => {
      if (mql.matches) setMobileMenuOpen(false);
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    mql.addEventListener("change", handleBreakpoint);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
      mql.removeEventListener("change", handleBreakpoint);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    document.title = "OneDay — AI Habit Tracker";

    const handleScroll = () => {
      const scrollPos = window.scrollY + 250;
      const systemEl = document.getElementById("system");
      const progressEl = document.getElementById("progress");
      const coachingEl = document.getElementById("coaching");
      const teamEl = document.getElementById("team");
      const faqEl = document.getElementById("faq");

      if (faqEl && scrollPos >= faqEl.offsetTop) {
        document.title = "FAQ — OneDay";
      } else if (teamEl && scrollPos >= teamEl.offsetTop) {
        document.title = "Team — OneDay";
      } else if (coachingEl && scrollPos >= coachingEl.offsetTop) {
        document.title = "AI Coach — OneDay";
      } else if (progressEl && scrollPos >= progressEl.offsetTop) {
        document.title = "Progress & Analytics — OneDay";
      } else if (systemEl && scrollPos >= systemEl.offsetTop) {
        document.title = "System — OneDay";
      } else {
        document.title = "OneDay — AI Habit Tracker";
      }
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleGoogleLogin = async () => {
    if (!termsAccepted) {
      toast.error("Agree to the Terms and Privacy Policy first.");
      return;
    }
    if (authLoading) return;

    setAuthLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });

      const credential = await signInWithPopup(auth, provider);
      if (!credential || !credential.user) {
        throw new Error("No user credential returned from Firebase.");
      }

      const fbUser = credential.user;
      localStorage.setItem("oneday_policy_accepted_v1", "true");

      useStore.getState().setFirebaseUser(fbUser);
      // Only celebrate once the account data actually loaded; the app state
      // handles a failed first sync with the blocking error screen.
      const synced = await useStore.getState().refreshFromBackend();

      if (synced) {
        setShowAuthModal(false);
        onLoginSuccess?.();
        toast.success("Welcome to OneDay");
      }
    } catch (error: any) {
      console.warn("[AUTH] Google login failed:", error);
      const code = String(error?.code || "");
      if (code === "auth/unauthorized-domain") {
        toast.error("Sign-in isn't available right now. Try again later, or contact support.");
      } else if (code === "auth/popup-blocked") {
        toast.error(
          window.self !== window.top
            ? "The preview frame blocks the sign-in popup. Open the app in its own browser tab, then try again."
            : "Your browser blocked the sign-in popup. Allow popups for this site, then try again."
        );
      } else if (code === "auth/popup-closed-by-user") {
        toast.error("Sign-in was closed before it finished. Try again.");
      } else if (
        code === "auth/operation-not-supported-in-this-environment" ||
        code === "auth/web-storage-unsupported"
      ) {
        toast.error("This browser blocks Google sign-in. Open the app in a normal browser tab and try again.");
      } else if (code === "auth/operation-not-allowed") {
        toast.error("Sign-in isn't available right now. Try again later, or contact support. You can still continue as a guest.");
      } else {
        toast.error("We could not sign you in. Check your connection and try again.");
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGuestLogin = async () => {
    if (!termsAccepted) {
      toast.error("Agree to the Terms and Privacy Policy first.");
      return;
    }
    if (authLoading) return;

    setAuthLoading(true);
    try {
      const credential = await signInAnonymously(auth);
      if (!credential || !credential.user) {
        throw new Error("No guest user credential returned.");
      }

      const fbUser = credential.user;
      localStorage.setItem("oneday_policy_accepted_v1", "true");

      useStore.getState().setFirebaseUser(fbUser);
      const synced = await useStore.getState().refreshFromBackend();

      if (synced) {
        setShowAuthModal(false);
        onLoginSuccess?.();
        toast.success("Signed in as a guest");
      }
    } catch (error: any) {
      console.warn("[Auth] Guest login failed:", error);
      const guestCode = String(error?.code || "");
      const guestMessage = String(error?.message || "");
      if (
        guestCode === "auth/admin-restricted-operation" ||
        guestCode === "auth/operation-not-allowed" ||
        guestMessage.includes("ADMIN_ONLY_OPERATION")
      ) {
        toast.error(
          "Sign-in isn't available right now. Try again later, or contact support. You can still sign in with Google."
        );
      } else if (guestCode === "auth/unauthorized-domain") {
        toast.error("Sign-in isn't available right now. Try again later, or contact support.");
      } else {
        toast.error("We could not start a guest session. Check your connection and try again.");
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (el) {
        const headerOffset = 80;
        const elementPosition = el.getBoundingClientRect().top;
        const offsetPosition = elementPosition + window.pageYOffset - headerOffset;

        window.scrollTo({
          top: offsetPosition,
          behavior: "smooth"
        });
      }
    });
  };

  return (
        <div className="min-h-screen bg-surface text-text selection:bg-text selection:text-bg font-sans w-full overflow-x-hidden relative">
          
          {/* Subtle Apple-style Ambient Vignette */}
          <div className="fixed inset-0 pointer-events-none z-0">
          </div>

          {/* REFINED NAVIGATION */}
          <header className="sticky top-0 left-0 right-0 z-50 bg-surface/85 backdrop-blur-xl border-b border-line/[0.08] h-16 md:h-20 transition-all">
            <div className="max-w-6xl mx-auto h-full px-5 sm:px-6 md:px-8 flex items-center justify-between gap-6">
              
              {/* Brand Wordmark */}
              <button 
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                aria-label="OneDay — back to top of page"
                className="flex items-center gap-2.5 cursor-pointer group shrink-0 select-none text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line focus-visible:ring-offset-2 focus-visible:ring-offset-black rounded-xl"
              >
                <MonolithLogo size={26} aria-hidden="true" />
                <span className="text-base sm:text-lg font-bold  text-text">
                  OneDay
                </span>
              </button>

              {/* Navigation Links */}
              <nav className="hidden md:flex items-center gap-7 text-xs sm:text-sm font-medium text-text">
                <button onClick={() => scrollToSection("system")} className="hover:text-text transition-colors cursor-pointer py-1">System</button>
                <button onClick={() => scrollToSection("progress")} className="hover:text-text transition-colors cursor-pointer py-1">Analytics</button>
                <button onClick={() => scrollToSection("coaching")} className="hover:text-text transition-colors cursor-pointer py-1">AI Coach</button>
                <button onClick={() => scrollToSection("team")} className="hover:text-text transition-colors cursor-pointer py-1">Creators</button>
                <button onClick={() => scrollToSection("faq")} className="hover:text-text transition-colors cursor-pointer py-1">FAQ</button>
              </nav>

              {/* Primary Action Button */}
              <div className="flex items-center gap-3">
                <button 
                  onClick={openAuthModal}
                  className="bg-text text-bg px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold  hover:bg-text active:scale-[0.98] transition-all cursor-pointer   whitespace-nowrap min-h-[40px] flex items-center justify-center"
                >
                  Start Your Journey
                </button>

                <button
                  ref={mobileMenuButtonRef}
                  type="button"
                  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                  aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                  aria-expanded={mobileMenuOpen}
                  aria-controls="landing-mobile-menu"
                  className="md:hidden p-2 rounded-xl bg-text/[0.04] border border-line text-text hover:bg-text/[0.08] transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line"
                >
                  {mobileMenuOpen ? <X size={18} aria-hidden="true" /> : <List size={18} aria-hidden="true" />}
                </button>
              </div>
            </div>

            {/* Mobile Drawer */}
            <AnimatePresence>
              {mobileMenuOpen && (
                <motion.div
                  id="landing-mobile-menu"
                  ref={mobileMenuRef}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="md:hidden absolute top-full left-0 right-0 bg-surface/95 backdrop-blur-2xl border-b border-line overflow-hidden  z-50 max-h-[calc(100dvh-4rem)] overflow-y-auto"
                >
                  <nav aria-label="Mobile navigation" className="px-6 py-5 flex flex-col text-sm font-medium text-text">
                    {[
                      { id: "system", label: "System" },
                      { id: "progress", label: "Analytics" },
                      { id: "coaching", label: "AI Coach" },
                      { id: "team", label: "Creators" },
                      { id: "faq", label: "FAQ" },
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => scrollToSection(item.id)}
                        className="text-left py-3.5 min-h-[48px] border-b border-line hover:text-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line"
                      >
                        {item.label}
                      </button>
                    ))}
                    <div className="pt-4">
                      <button 
                        type="button"
                        onClick={() => { setMobileMenuOpen(false); openAuthModal(); }}
                        className="w-full min-h-[48px] bg-text text-bg py-3 rounded-full text-xs font-semibold   text-center"
                      >
                        Start Your Journey
                      </button>
                    </div>
                  </nav>
                </motion.div>
              )}
            </AnimatePresence>
          </header>

          <main className="relative z-10">

            {/* HERO SECTION WITH INTEGRATED PRODUCT PREVIEW */}
            <section className="pt-14 sm:pt-20 md:pt-24 pb-14 sm:pb-20 md:pb-28 px-5 sm:px-6 md:px-8 max-w-6xl mx-auto flex flex-col items-center text-center">
              
              {/* Category Eyebrow */}
              <motion.div 
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="inline-flex items-center gap-2 text-text text-[11px] sm:text-xs font-mono   bg-text/[0.04] border border-line/[0.08] px-4 py-1.5 rounded-full mb-6 sm:mb-8 backdrop-blur-sm select-none"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-secondary" aria-hidden="true" />
                <span>Personal Habit & Discipline System</span>
              </motion.div>

              {/* Main Hero Typography: OneDay. / Become Better. (Exact copy strictly preserved) */}
              <motion.div 
                ref={headlineMag.ref}
                style={{ x: headlineMag.x, y: headlineMag.y }}
                {...headlineMag.handlers}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-1.5 sm:space-y-2 mb-6 sm:mb-8 max-w-4xl mx-auto select-none"
              >
                <h1 className="text-5xl sm:text-7xl md:text-8xl lg:text-[7.25rem] font-bold  text-text leading-[0.96]">
                  OneDay.
                </h1>
                <h2 className="text-3xl sm:text-5xl md:text-6xl lg:text-[4.25rem] font-light sm:font-normal  text-text leading-[1.08] mt-1 sm:mt-2">
                  Become Better.
                </h2>
              </motion.div>

              {/* Concise Supporting Sentence (Exact copy strictly preserved) */}
              <motion.p 
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.16 }}
                className="text-base sm:text-lg md:text-xl text-text max-w-xl mx-auto font-normal leading-relaxed mb-8 sm:mb-10 text-balance"
              >
                A calm, precise operating system for building consistent daily routines, protecting your momentum, and achieving your potential.
              </motion.p>

              {/* CTAs (Exact copy strictly preserved) */}
              <motion.div 
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.24 }}
                className="flex flex-col sm:flex-row items-center justify-center gap-3.5 sm:gap-4 mb-14 sm:mb-20 w-full sm:w-auto"
              >
                <motion.button 
                  ref={startMag.ref}
                  style={{ x: startMag.x, y: startMag.y }}
                  {...startMag.handlers}
                  onClick={openAuthModal}
                  className="w-full sm:w-auto bg-accent text-bg px-8 py-3.5 sm:px-9 sm:py-4 rounded-full text-sm font-semibold  hover:bg-accent/90 active:scale-[0.98] transition-colors cursor-pointer flex items-center justify-center gap-2 group min-h-[48px]"
                >
                  <span>Start Your Journey</span>
                  <ArrowRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
                </motion.button>
                <button 
                  onClick={() => scrollToSection("system")}
                  className="sweep-link w-full sm:w-auto text-text hover:text-text px-6 py-3.5 sm:py-4 text-sm font-medium transition-colors cursor-pointer flex items-center justify-center rounded-full hover:bg-text/[0.04] min-h-[48px]"
                >
                  Explore System
                </button>
              </motion.div>

              {/* Integrated Product Visual Preview (Authentic App UI) */}
              <motion.div 
                initial={{ opacity: 0, y: 28 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.32 }}
                className="w-full max-w-4xl bg-surface border border-line rounded-2xl sm:rounded-3xl p-5 sm:p-7 md:p-8  text-left relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 w-72 h-72 bg-text/[0.02] rounded-full blur-3xl pointer-events-none" />

                {/* Dashboard Frame Header */}
                <div className="flex items-center justify-between pb-4 sm:pb-5 border-b border-line/[0.06] mb-5 sm:mb-6">
                  <div className="flex items-center gap-2.5 sm:gap-3">
                    <MonolithLogo size={28} aria-hidden="true" />
                    <div>
                      <div className="text-xs sm:text-sm font-semibold text-text ">Daily Execution Dashboard</div>
                      <div className="text-[10px] text-secondary font-mono">Live Operating Environment · Level 7</div>
                    </div>
                  </div>
                  <div className="text-[11px] sm:text-xs font-mono font-medium text-text bg-text/[0.04] px-2.5 sm:px-3 py-1 rounded-lg border border-line shrink-0 tabular-nums">
                    92% Consistency
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-start">
                  
                  {/* Left: Interactive Habit List Preview */}
                  <div className="md:col-span-7 space-y-2.5 sm:space-y-3">
                    <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-mono   text-secondary mb-1">
                      <span>Today's Habits</span>
                      <span>3 Active Protocols</span>
                    </div>
                    
                    {/* Habit 1 */}
                    <div className="bg-surface border border-line/[0.06] rounded-xl sm:rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 sm:gap-4 transition-colors">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-semibold text-text truncate">Morning Protocol</div>
                        <div className="text-[11px] text-secondary truncate">Every Day · 06:30 AM</div>
                      </div>
                      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                        <div className="flex items-center gap-1 text-accent font-mono text-xs font-bold" title="Current streak: 14 days">
                          <Fire size={14} className="fill-accent text-accent" />
                          <span>14</span>
                        </div>
                        <button 
                          type="button"
                          onClick={() => setDemoDone1(!demoDone1)}
                          aria-label="Toggle Morning Protocol completed"
                          className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                            demoDone1 ? "bg-text text-bg border-line " : "border-line text-text hover:border-line"
                          }`}
                        >
                          <Check size={14} className={demoDone1 ? "opacity-100" : "opacity-0"} />
                        </button>
                      </div>
                    </div>

                    {/* Habit 2 (Freeze Protected) */}
                    <div className="bg-surface border border-line/[0.06] rounded-xl sm:rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 sm:gap-4 transition-colors">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-semibold text-text truncate">Football Training</div>
                        <div className="text-[11px] text-secondary font-medium truncate flex items-center gap-1">
                          <span>Custom Schedule · Freeze Protected</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                        <div className="flex items-center gap-1 text-secondary font-mono text-xs font-bold bg-surface px-2 py-0.5 rounded border border-line" title="Streak protected by freeze: 8 days">
                          <Fire size={14} className="text-secondary fill-current" />
                          <Snowflake size={11} className="text-secondary" />
                          <span>8</span>
                        </div>
                        <button 
                          type="button"
                          onClick={() => setDemoDone2(!demoDone2)}
                          aria-label="Toggle Football Training completed"
                          className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                            demoDone2 ? "bg-text text-bg border-line " : "border-line text-text hover:border-line"
                          }`}
                        >
                          <Check size={14} className={demoDone2 ? "opacity-100" : "opacity-0"} />
                        </button>
                      </div>
                    </div>

                    {/* Habit 3 */}
                    <div className="bg-surface border border-line/[0.06] rounded-xl sm:rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 sm:gap-4 transition-colors">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-semibold text-text truncate">Deep Focus Architecture</div>
                        <div className="text-[11px] text-secondary truncate">Weekdays · 90 min</div>
                      </div>
                      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                        <div className="flex items-center gap-1 text-accent font-mono text-xs font-bold" title="Current streak: 21 days">
                          <Fire size={14} className="fill-accent text-accent" />
                          <span>21</span>
                        </div>
                        <button 
                          type="button"
                          onClick={() => setDemoDone3(!demoDone3)}
                          aria-label="Toggle Deep Focus Architecture completed"
                          className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                            demoDone3 ? "bg-text text-bg border-line " : "border-line text-text hover:border-line"
                          }`}
                        >
                          <Check size={14} className={demoDone3 ? "opacity-100" : "opacity-0"} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right: Progression & AI Coach Preview */}
                  <div className="md:col-span-5 space-y-3 sm:space-y-4">
                    <div className="bg-surface border border-line/[0.06] rounded-xl sm:rounded-2xl p-3.5 sm:p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-mono text-secondary  ">
                        <span>Progression Title</span>
                        <span className="text-text">Tier 4</span>
                      </div>
                      <div>
                        <div className="text-sm sm:text-base font-bold text-text ">Iron Architect</div>
                        <div className="text-[11px] text-text font-mono mt-0.5 tabular-nums">Level 7 · 1,420 / 2,000 XP</div>
                      </div>
                      <div className="w-full bg-surface rounded-full h-1.5 overflow-hidden">
                        <div className="bg-text h-full rounded-full w-[71%]" />
                      </div>
                    </div>

                    <div className="bg-surface border border-line/[0.06] rounded-xl sm:rounded-2xl p-3.5 sm:p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] sm:text-[11px] font-mono text-secondary  ">AI Coach</span>
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-secondary">
                          <span className="w-1.5 h-1.5 rounded-full bg-surface" />
                          Online
                        </span>
                      </div>
                      <p className="text-xs text-text leading-relaxed font-normal">
                        "Consistency is compounding. Protect your streak with deliberate pacing."
                      </p>
                    </div>
                  </div>

                </div>

                {/* Card Footer Ticker */}
                <div className="pt-3.5 sm:pt-4 mt-4 border-t border-line/[0.06] flex items-center justify-between text-[11px] text-secondary">
                  <span className="truncate">Tactile Check-In Enabled</span>
                  <span className="font-mono text-text text-[10px] sm:text-[11px] shrink-0">Real-Time State Authority</span>
                </div>
              </motion.div>

            </section>


            {/* SECTION 1 — HABIT TRACKING & CONSISTENCY */}
            <section id="system" className="py-24 md:py-36 px-5 sm:px-6 md:px-12 max-w-6xl mx-auto border-t border-line/[0.06] scroll-mt-20">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
                
                <div className="lg:col-span-5 space-y-4 sm:space-y-5 text-left">
                  <Reveal>
                    <span className="text-xs font-mono text-secondary   block">
                      01 / Habit Architecture
                    </span>
                  </Reveal>
                  <Reveal delay={0.08}>
                    <h2 className="text-3xl sm:text-4xl font-bold  text-text leading-tight">
                      Schedules built for real life, not rigid perfection.
                    </h2>
                  </Reveal>
                  <Reveal delay={0.16}>
                    <p className="text-text text-sm sm:text-base leading-relaxed">
                      Configure routines to match your exact life cadence—daily, weekdays, or custom days. Rest days are preserved as intentional recovery, ensuring your metrics remain honest and useful.
                    </p>
                  </Reveal>
                </div>

                <div className="lg:col-span-7 bg-surface border border-line rounded-2xl sm:rounded-3xl p-3.5 sm:p-6 md:p-8 space-y-4 sm:space-y-6 text-left">
                  {/* Top row with Title and Schedule Preset selector */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono text-text   font-semibold">Weekly Rhythm Configuration</div>
                      <div className="text-[11px] text-secondary mt-0.5">Interactive Cadence Simulator</div>
                    </div>

                    {/* Schedule Presets */}
                    <div className="flex items-center gap-1 bg-surface p-1 rounded-xl border border-line self-start sm:self-auto">
                      {[
                        { id: "weekdays", label: "Weekdays" },
                        { id: "every_day", label: "Every Day" },
                        { id: "weekends", label: "Weekends" },
                      ].map((preset) => {
                        const isActive = schedulePreset === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handlePresetClick(preset.id as any)}
                            className={`px-2.5 py-1 text-[11px] font-medium rounded-lg transition-all cursor-pointer ${
                              isActive
                                ? "bg-text text-bg font-semibold "
                                : "text-text hover:text-text"
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 7-Day Responsive Grid Selector: Fixed layout defect with equal widths, controlled height, and zero label overlap */}
                  <div className="grid grid-cols-7 w-full gap-1 sm:gap-2 text-center select-none" role="group" aria-label="Weekly rhythm day selector">
                    {DAYS_OF_WEEK.map((day) => {
                      const isSelected = selectedDays.includes(day.id);
                      return (
                        <button
                          key={day.id}
                          type="button"
                          onClick={() => handleToggleDay(day.id)}
                          aria-pressed={isSelected}
                          aria-label={`${day.full}: ${isSelected ? "Scheduled Active Day" : "Rest Day"}`}
                          className={`group flex flex-col items-center justify-center w-full min-w-0 h-14 sm:h-16 py-1.5 sm:py-2 px-0.5 rounded-xl sm:rounded-2xl border transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-line ${
                            isSelected
                              ? "bg-text text-bg border-line "
                              : "bg-surface text-text hover:text-text border-line hover:border-line hover:bg-surface"
                          }`}
                        >
                          <span className="text-[11px] min-[360px]:text-xs sm:text-sm font-bold  truncate block w-full text-center leading-none">
                            <span className="inline min-[360px]:hidden">{day.short}</span>
                            <span className="hidden min-[360px]:inline">{day.label}</span>
                          </span>
                          <div className="flex items-center justify-center gap-1 mt-1 sm:mt-1.5 shrink-0">
                            <span
                              className={`w-1.5 h-1.5 rounded-full transition-colors shrink-0 ${
                                isSelected ? "bg-bg" : "bg-hover"
                              }`}
                            />
                            <span
                              className={`text-[9px] sm:text-[10px] font-mono   hidden lg:inline leading-none ${
                                isSelected ? "text-bg font-semibold" : "text-secondary"
                              }`}
                            >
                              {isSelected ? "Active" : "Rest"}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Dynamic Summary & Smart Rest Guard context */}
                  <div className="pt-3 sm:pt-4 border-t border-line/[0.06] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-text shrink-0" />
                        <span className="text-text font-medium">
                          {selectedDays.length} Scheduled {selectedDays.length === 1 ? "Day" : "Days"}
                        </span>
                        <span className="text-secondary">·</span>
                        <span className="w-2 h-2 rounded-full bg-hover shrink-0" />
                        <span className="text-text">
                          {7 - selectedDays.length} Protected Rest {7 - selectedDays.length === 1 ? "Day" : "Days"}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-text">
                        {schedulePreset === "weekdays"
                          ? "Protocol: Mon–Fri"
                          : schedulePreset === "every_day"
                          ? "Protocol: Daily"
                          : schedulePreset === "weekends"
                          ? "Protocol: Sat–Sun"
                          : "Protocol: Custom Cadence"}
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-text leading-relaxed">
                      Smart Rest Guard: Non-scheduled days are treated as intentional recovery. They never count as missed completions or break your active habit streak.
                    </p>
                  </div>

                </div>

              </div>
            </section>


            {/* SECTION 2 — PROGRESS & ANALYTICS */}
            <section id="progress" className="py-24 md:py-36 px-6 md:px-12 max-w-6xl mx-auto border-t border-line/[0.06] scroll-mt-20">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
                
                <div className="lg:col-span-7 order-2 lg:order-1 bg-surface border border-line/[0.08] rounded-3xl p-8 sm:p-10 space-y-6">
                  <div className="flex items-center justify-between text-xs font-mono text-secondary  ">
                    <span>30-Day Completion Matrix</span>
                    <span className="text-text">94% Accuracy</span>
                  </div>

                  <div className="grid grid-cols-10 gap-2">
                    {Array.from({ length: 30 }).map((_, i) => {
                      const isFreeze = i === 14;
                      const isRest = i === 5 || i === 12 || i === 19 || i === 26;
                      const isDone = !isRest && !isFreeze && i < 28;

                      return (
                        <div
                          key={i}
                          className={`aspect-square rounded-md flex items-center justify-center text-[10px] font-mono ${
                            isFreeze
                              ? "bg-surface border border-line text-secondary"
                              : isDone
                              ? "bg-text text-bg font-semibold"
                              : isRest
                              ? "bg-text/[0.04] text-secondary border border-line/[0.04]"
                              : "bg-surface border border-line text-secondary"
                          }`}
                          title={`Day ${i + 1}`}
                        >
                          {isFreeze ? <Snowflake size={12} aria-label="Frozen" /> : null}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-6 text-xs text-text pt-3 border-t border-line/[0.06]">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm bg-text" />
                      <span>Completed</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm bg-surface" />
                      <span>Freeze Protected</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm bg-text/[0.05]" />
                      <span>Rest Day</span>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 order-1 lg:order-2 space-y-5">
                  <span className="text-xs font-mono text-secondary   block">
                    02 / Analytics & Freezes
                  </span>
                  <h2 className="text-3xl sm:text-4xl font-bold  text-text leading-tight">
                    Never lose your momentum to a single bad day.
                  </h2>
                  <p className="text-text text-sm sm:text-base leading-relaxed">
                    Streak freezes shield your habit data during unavoidable disruptions. Your statistics remain completely honest while preventing the psychological reset that causes people to give up.
                  </p>
                </div>

              </div>
            </section>


            {/* SECTION 3 — AI COACHING */}
            <section id="coaching" className="py-24 md:py-36 px-6 md:px-12 max-w-6xl mx-auto border-t border-line/[0.06] scroll-mt-20">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
                
                <div className="lg:col-span-5 space-y-5">
                  <span className="text-xs font-mono text-secondary   block">
                    03 / Intelligent Mentorship
                  </span>
                  <h2 className="text-3xl sm:text-4xl font-bold  text-text leading-tight">
                    An AI Coach that understands your exact habits.
                  </h2>
                  <p className="text-text text-sm sm:text-base leading-relaxed">
                    Connected directly to your completion history and streak trends, the OneDay AI Coach provides targeted, pragmatic guidance when discipline encounters friction.
                  </p>
                </div>

                <div className="lg:col-span-7 bg-surface border border-line/[0.08] rounded-3xl p-8 sm:p-10 space-y-5">
                  <div className="flex items-center justify-between text-xs font-mono text-secondary  ">
                    <span>Active Coaching Session</span>
                    <span className="text-secondary">Online</span>
                  </div>

                  <div className="space-y-4 text-xs sm:text-sm">
                    <div className="bg-surface border border-line rounded-2xl p-4 text-text max-w-[85%]">
                      "You've logged 14 consecutive morning sessions, but delayed today's deep work block. What's causing resistance?"
                    </div>
                    <div className="bg-text text-bg font-medium rounded-2xl p-4 ml-auto max-w-[80%] ">
                      "Low energy today. Considering skipping."
                    </div>
                    <div className="bg-surface border border-line rounded-2xl p-4 text-text max-w-[85%]">
                      "Don't negotiate the full 90 minutes. Drop the threshold to 20 minutes of focus. Preserve the habit of showing up."
                    </div>
                  </div>
                </div>

              </div>
            </section>


            {/* SECTION 4 — CREATORS (Kendriya Vidyalaya Gachibowli) */}
            <section id="team" className="py-24 md:py-36 px-6 md:px-12 max-w-6xl mx-auto border-t border-line/[0.06] scroll-mt-20">
              <div className="max-w-3xl mb-16 space-y-4">
                <span className="text-xs font-mono text-secondary   block">
                  The Creators
                </span>
                <h2 className="text-3xl sm:text-4xl font-bold  text-text leading-tight">
                  Built by students who demanded better tools.
                </h2>
                <p className="text-text text-sm sm:text-base leading-relaxed">
                  We are students of Kendriya Vidyalaya Gachibowli (KVGB). We built OneDay because existing habit apps were filled with clutter and gimmicks. We wanted a calm, precise system for self-improvement.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                
                <div className="bg-surface border border-line/[0.08] rounded-3xl p-8 flex flex-col justify-between space-y-6">
                  <div className="space-y-4">
                    <div className="w-12 h-12 rounded-xl bg-surface border border-line flex items-center justify-center font-bold text-text text-lg">
                      K
                    </div>
                    <div>
                      <h3 className="font-bold text-base text-text">Kante Harsha Vardhan</h3>
                      <div className="text-xs font-mono text-secondary mt-0.5">Founder · Product Vision</div>
                    </div>
                    <p className="text-xs text-text leading-relaxed">
                      Focused on product philosophy, direction, and the core discipline methodology behind OneDay.
                    </p>
                  </div>
                  <div className="text-[10px] font-mono text-secondary pt-2 border-t border-line/[0.05]">KVGB Creator</div>
                </div>

                <div className="bg-surface border border-line/[0.08] rounded-3xl p-8 flex flex-col justify-between space-y-6">
                  <div className="space-y-4">
                    <div className="w-12 h-12 rounded-xl bg-surface border border-line flex items-center justify-center font-bold text-text text-lg">
                      V
                    </div>
                    <div>
                      <h3 className="font-bold text-base text-text">Vemuri Venkata Vikhyath</h3>
                      <div className="text-xs font-mono text-secondary mt-0.5">Systems & Feature Strategy</div>
                    </div>
                    <p className="text-xs text-text leading-relaxed">
                      Architected streak logic, freeze mechanisms, and backend persistence structures.
                    </p>
                  </div>
                  <div className="text-[10px] font-mono text-secondary pt-2 border-t border-line/[0.05]">KVGB Creator</div>
                </div>

                <div className="bg-surface border border-line/[0.08] rounded-3xl p-8 flex flex-col justify-between space-y-6">
                  <div className="space-y-4">
                    <div className="w-12 h-12 rounded-xl bg-surface border border-line flex items-center justify-center font-bold text-text text-lg">
                      R
                    </div>
                    <div>
                      <h3 className="font-bold text-base text-text">Ravuru Trinay Karthik Ram</h3>
                      <div className="text-xs font-mono text-secondary mt-0.5">Design & User Experience</div>
                    </div>
                    <p className="text-xs text-text leading-relaxed">
                      Crafted the monochrome visual identity, minimalist typography, and interface precision.
                    </p>
                  </div>
                  <div className="text-[10px] font-mono text-secondary pt-2 border-t border-line/[0.05]">KVGB Creator</div>
                </div>

              </div>
            </section>


            {/* FREQUENTLY ASKED QUESTIONS */}
            <section id="faq" className="py-24 md:py-36 px-6 md:px-12 max-w-4xl mx-auto border-t border-line/[0.06] scroll-mt-20">
              <div className="mb-12 space-y-3">
                <span className="text-xs font-mono text-secondary   block">
                  Support & Clarity
                </span>
                <h2 className="text-3xl sm:text-4xl font-bold  text-text">
                  Frequently Asked Questions
                </h2>
              </div>

              <div className="divide-y divide-line/[0.06]">
                {FAQS.map((faq, idx) => {
                  const isOpen = openFaqIndex === idx;
                  return (
                    <div key={faq.question} className="py-6">
                      <button
                        type="button"
                        onClick={() => toggleFaq(idx)}
                        aria-expanded={isOpen}
                        className="w-full text-left flex items-center justify-between gap-6 cursor-pointer focus:outline-none select-none"
                      >
                        <span className="text-base font-medium text-text ">
                          {faq.question}
                        </span>
                        <div className={`shrink-0 text-text transition-transform duration-200 ${isOpen ? "rotate-180 text-text" : ""}`}>
                          <CaretDown size={18} />
                        </div>
                      </button>

                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <p className="pt-3 text-sm text-text leading-relaxed">
                              {faq.answer}
                            </p>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </section>


            {/* FINAL CTA SECTION */}
            <section className="py-24 md:py-36 px-6 md:px-12 max-w-5xl mx-auto border-t border-line/[0.06] text-center">
              <div className="space-y-6 max-w-2xl mx-auto">
                <Reveal>
                  <h2 className="text-4xl sm:text-6xl font-bold  text-text">
                    Start with one day.
                  </h2>
                </Reveal>
                <Reveal delay={0.1}>
                  <p className="text-text text-base sm:text-lg leading-relaxed">
                    You do not need to solve your entire life today. You only need to show up once.
                  </p>
                </Reveal>
                <Reveal delay={0.2} className="pt-4">
                  <motion.button 
                    ref={finalStartMag.ref}
                    style={{ x: finalStartMag.x, y: finalStartMag.y }}
                    {...finalStartMag.handlers}
                    onClick={openAuthModal}
                    className="bg-accent text-bg px-9 py-4 rounded-full text-sm font-semibold  hover:bg-accent/90 active:scale-[0.98] transition-colors cursor-pointer inline-flex items-center gap-2.5 min-h-[48px]"
                  >
                    <span>Start Your Journey</span>
                    <ArrowRight size={16} />
                  </motion.button>
                </Reveal>
              </div>
            </section>

          </main>

          {/* FOOTER */}
          <footer className="py-12 border-t border-line/[0.08] bg-bg text-xs text-secondary">
            <nav
              aria-label="Footer"
              className="max-w-7xl mx-auto px-6 md:px-12 flex flex-col md:flex-row items-center justify-between gap-6 text-center md:text-left"
            >
              
              <div className="flex items-center gap-2.5">
                <MonolithLogo size={22} aria-hidden="true" />
                <span className="font-semibold text-text ">OneDay</span>
                <span>·</span>
                <span>Become Better</span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-text">
                <a
                  href={ONEDAY_CONTACT.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`OneDay on Instagram, ${ONEDAY_CONTACT.instagramHandle} (opens in a new tab)`}
                  className="min-h-[44px] inline-flex items-center gap-1.5 hover:text-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line rounded-md px-1"
                >
                  <InstagramLogo size={14} aria-hidden="true" />
                  <span>{ONEDAY_CONTACT.instagramHandle}</span>
                </a>
                <a
                  href={ONEDAY_CONTACT.emailMailto}
                  aria-label={`Email OneDay at ${ONEDAY_CONTACT.email}`}
                  className="sweep-link min-h-[44px] inline-flex items-center gap-1.5 hover:text-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line rounded-md px-1"
                >
                  <EnvelopeSimple size={14} aria-hidden="true" />
                  <span>{ONEDAY_CONTACT.email}</span>
                </a>
                <a
                  href="/privacy"
                  className="sweep-link min-h-[44px] inline-flex items-center hover:text-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line rounded-md px-1"
                >
                  Privacy
                </a>
                <a
                  href="/terms"
                  className="sweep-link min-h-[44px] inline-flex items-center hover:text-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line rounded-md px-1"
                >
                  Terms
                </a>
              </div>

              <div className="text-secondary font-mono text-[11px]">
                © {new Date().getFullYear()} OneDay. All rights reserved.
              </div>
            </nav>
          </footer>

          {/* AUTH MODAL */}
          <AnimatePresence>
            {showAuthModal && (
              <div className="ol-firstrun fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  className="ol-scrim absolute inset-0 backdrop-blur-md"
                  onClick={() => {
                    if (!authLoading) {
                      setShowAuthModal(false);
                      setTermsAccepted(false);
                      setIsChecked(false);
                    }
                  }}
                />
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Sign in to OneDay"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 12 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  className="relative z-10 w-full sm:max-w-md min-h-[70dvh] sm:min-h-0 sm:max-h-[90dvh] bg-surface border border-line rounded-t-sheet sm:rounded-sheet p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:p-8 flex flex-col text-left"
                >
                  <p className="text-13 text-secondary">OneDay</p>

                  {!termsAccepted ? (
                    <div className="flex-1 flex flex-col pt-6">
                      <h2 className="text-28 font-semibold leading-tight text-text">
                        Do you agree to the Terms and Privacy Policy?
                      </h2>
                      <p className="mt-3 text-15 text-secondary max-w-[65ch]">
                        Read both, then tick the box to continue.
                      </p>

                      <label className="mt-6 flex items-start gap-3 rounded-card border border-line bg-surface p-4 cursor-pointer">
                        <input
                          type="checkbox"
                          id="agree-policies"
                          checked={isChecked}
                          onChange={(e) => setIsChecked(e.target.checked)}
                          className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-accent)] transition-transform duration-150 ease-out active:scale-75 cursor-pointer"
                        />
                        <span className="text-15 text-secondary leading-relaxed">
                          I agree to the{" "}
                          <a href="/terms" className="text-text underline">
                            Terms
                          </a>{" "}
                          and{" "}
                          <a href="/privacy" className="text-text underline">
                            Privacy Policy
                          </a>
                          .
                        </span>
                      </label>

                      <div className="mt-auto pt-8">
                        <Button
                          size="lg"
                          fullWidth
                          onClick={() => {
                            if (isChecked) {
                              setTermsAccepted(true);
                            }
                          }}
                          disabled={!isChecked}
                        >
                          Agree and continue
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col pt-6">
                      <h2 className="text-28 font-semibold leading-tight text-text">
                        How do you want to sign in?
                      </h2>
                      <p className="mt-3 text-15 text-secondary max-w-[65ch]">
                        Use a Google account, or continue as a guest.
                      </p>

                      <div className="mt-auto pt-8 space-y-3">
                        <Button
                          size="lg"
                          fullWidth
                          onClick={handleGoogleLogin}
                          disabled={authLoading}
                          isLoading={authLoading}
                        >
                          {authLoading ? "Signing in..." : "Continue with Google"}
                        </Button>
                        <Button
                          size="lg"
                          fullWidth
                          variant="secondary"
                          onClick={handleGuestLogin}
                          disabled={authLoading}
                          isLoading={authLoading}
                        >
                          {authLoading ? "Signing in..." : "Continue as guest"}
                        </Button>
                        {!authLoading && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="md"
                            onClick={() => setTermsAccepted(false)}
                          >
                            Back
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </motion.div>
              </div>
            )}
          </AnimatePresence>

        </div>
  );
}

export default LandingScreen;
