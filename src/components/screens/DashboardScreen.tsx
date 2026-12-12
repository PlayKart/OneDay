import { useState, useEffect } from "react";
import { useStore } from "../../store/useStore";
import { notifyRouteChange } from "../../utils/routes";
import { User } from "../../types";
import { MotivationalQuote } from "../MotivationalQuote";
import { HabitList } from "../HabitList";
import { Target, Zap, Activity, Trophy, Plus, Shield, CheckCircle2, Lock, Snowflake, Coffee, Flame } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "react-hot-toast";
import { isHabitScheduledForToday, getTodayHabitStats } from "../../lib/habitUtils";
import { getPersonalizedGreeting } from "../../utils/greetingUtils";
import { getEquippedTitle } from "../../utils/titleUtils";
import { normalizeLevelProgress } from "../../utils";
import { perfLogger } from "../../utils/perfLogger";
import { useFreezeCountdown } from "../../utils/freezeUtils";
import { DashboardCampaignBanner } from "../DashboardCampaignBanner";
import { MonolithLogo } from "../MonolithLogo";

export function DashboardScreen() {
  const { 
    user, 
    habits, 
    setActiveTab, 
    refreshFromBackend,
    activeLevelUpEvent,
    isAcknowledgingLevelUp,
    levelUpError,
    acknowledgeActiveLevelUpEvent,
    openShareStreakModal,
  } = useStore();
  const { isFrozen, formattedEndDate, timeRemaining, credits } = useFreezeCountdown(user, () => {
    refreshFromBackend();
  });

  const [prevXp, setPrevXp] = useState<number>(user?.xp ?? 0);
  const [xpPop, setXpPop] = useState(false);

  useEffect(() => {
    const elapsed = Math.round(performance.now());
    if ((import.meta as any).env?.DEV) {
      console.log(`[PERF] dashboard-ready: ${elapsed}ms`);
    }
    perfLogger.mark("dashboardReady", elapsed);

    // Requirement 1 & 6: Measure exact calibration completion -> Protocol Alpha visible transition latency
    try {
      performance.mark("protocolAlphaVisible");
      if (performance.getEntriesByName("calibrationComplete").length > 0) {
        const existing = performance.getEntriesByName("calibrationToProtocolAlpha");
        if (existing.length === 0) {
          const measure = performance.measure(
            "calibrationToProtocolAlpha",
            "calibrationComplete",
            "protocolAlphaVisible"
          );
          if ((import.meta as any).env?.DEV) {
            console.log(`[PERF] Calibration -> Protocol Alpha transition: ${measure.duration.toFixed(2)}ms (target: ~1ms)`);
          }
        }
      }
    } catch (_) {}
  }, []);

  useEffect(() => {
    if (!user) return;
    if (user.xp !== prevXp) {
      setXpPop(true);
      const timer = setTimeout(() => setXpPop(false), 900);
      setPrevXp(user.xp);
    }
  }, [user?.xp, prevXp]);


  // Requirement 3: Progressive rendering: render Protocol Alpha immediately with fallback/skeleton states
  const fallbackUser: User = {
    id: "active",
    name: "Champion",
    xp: 0,
    level: 1,
    streak: 0,
    currentStreak: 0,
    longestStreak: 0,
    levelProgress: 0,
  };
  const activeUser: User = user || fallbackUser;

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const safeHabits = Array.isArray(habits) ? habits : [];
  const stats = getTodayHabitStats(safeHabits);
  const todaysHabits = stats.todayHabits;
  const completedToday = stats.completedTodayCount; 
  const totalHabits = stats.totalTodayCount;
  const completionPercentage = stats.completionPercentage;

  const rawXP = typeof activeUser.xp === "number" && !isNaN(activeUser.xp) ? Math.max(0, activeUser.xp) : 0;
  const rawLevel = typeof activeUser.level === "number" && !isNaN(activeUser.level) && activeUser.level >= 1 ? Math.floor(activeUser.level) : 1;
  const currentLevel = rawLevel;
  const currentXP = rawXP;
  const progressPercentage = normalizeLevelProgress(activeUser.levelProgress);

  const equippedTitle = getEquippedTitle(activeUser);
  const isStreakLoading = !user || (typeof activeUser.currentStreak !== "number" && typeof activeUser.streak !== "number");
  const activeStreak = typeof activeUser.currentStreak === "number" && !isNaN(activeUser.currentStreak)
    ? activeUser.currentStreak
    : (typeof activeUser.streak === "number" && !isNaN(activeUser.streak) ? activeUser.streak : 0);
  const longestStreak = typeof activeUser.longestStreak === "number" && !isNaN(activeUser.longestStreak)
    ? activeUser.longestStreak
    : (typeof (activeUser as any).longest_streak === "number" && !isNaN((activeUser as any).longest_streak)
    ? (activeUser as any).longest_streak
    : null);

  const greeting = getPersonalizedGreeting({
    user: activeUser, habits, completedTodayCount: completedToday, totalHabitsCount: totalHabits, isFrozen: Boolean(isFrozen),
  });

  return (
    <div className="w-full max-w-[1200px] mx-auto px-4 md:px-8 py-6 md:py-10 pb-28 sm:pb-32 space-y-6 overflow-x-hidden min-h-0 relative">
      <DashboardCampaignBanner onOpenShareStreak={() => openShareStreakModal()} user={user} />
      
      {/* Subtle icy highlight only when frozen */}
      {isFrozen && (
        <div className="absolute top-[-5%] left-[-5%] w-[40%] h-[40%] bg-cyan-600/[0.05] rounded-full blur-[140px] pointer-events-none" />
      )}

      {/* PREMIUM FROZEN STATE CARD */}
      {isFrozen && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-10 bg-[#0a0e14] border border-cyan-500/30 rounded-2xl p-6 sm:p-7 shadow-[0_4px_35px_rgba(6,182,212,0.12)] ring-1 ring-cyan-500/20 backdrop-blur-xl overflow-hidden text-left space-y-5"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/[0.06] via-transparent to-cyan-500/[0.02] pointer-events-none" />
          
          {/* Card Top: ❄ STREAK PROTECTION + Lock Indicator */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-cyan-500/20 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-lg text-cyan-300 shadow-[0_0_16px_rgba(6,182,212,0.2)]">
                <Snowflake size={20} className="text-cyan-300" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xs font-mono font-black tracking-widest text-white uppercase">
                    STREAK PROTECTION
                  </h2>
                  <span className="text-[9px] font-mono uppercase text-cyan-300 bg-cyan-500/20 border border-cyan-500/35 px-2 py-0.5 rounded-full tracking-widest font-bold">
                    FROZEN
                  </span>
                </div>
                <p className="text-xs text-cyan-200/80 mt-0.5">
                  Your streak is protected.
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 self-start sm:self-center px-3 py-1.5 rounded-xl bg-cyan-950/60 border border-cyan-500/30 text-[10px] font-mono font-bold text-cyan-300 shadow-sm">
              <Lock size={12} className="text-cyan-400" />
              <span className="uppercase tracking-wider">LOCKED UNTIL EXPIRATION</span>
            </div>
          </div>

          {/* Center Grid: EXPIRES & REMAINING */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 relative z-10">
            <div className="p-4 rounded-xl bg-white/[0.02] border border-cyan-500/20 space-y-1">
              <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                EXPIRES
              </div>
              <div className="text-base font-bold text-white tracking-tight">
                {formattedEndDate || "Scheduled date"}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white/[0.02] border border-cyan-500/20 space-y-1">
              <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                REMAINING
              </div>
              <div className="text-base font-bold font-mono text-cyan-300 tracking-tight">
                {timeRemaining.displayRemaining}
              </div>
            </div>
          </div>

          {/* Progress Bar & locked footer */}
          <div className="space-y-2 relative z-10 pt-1">
            <div className="w-full h-2 bg-white/[0.06] rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-cyan-400 to-cyan-200 rounded-full transition-all duration-500 shadow-[0_0_12px_rgba(6,182,212,0.4)]"
                style={{ width: `${Math.min(100, Math.max(15, (timeRemaining.days / 7) * 100))}%` }}
              />
            </div>
            <div className="flex justify-between items-center text-[11px] font-mono text-neutral-400">
              <span>Freeze locked until expiration.</span>
              <span className="text-cyan-300 font-semibold">{credits} Credits Left</span>
            </div>
          </div>
        </motion.div>
      )}

      {/* HEADER ROW */}
      <header className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-end gap-4 pb-2">
        <div className="min-w-0">
          {/* Brand lockup doubles as the app's home control: tapping the
              OneDay mark always returns to the dashboard. */}
          <div className="flex items-center gap-2.5 mb-3">
            <MonolithLogo size={26} onClick={() => setActiveTab("dashboard")} aria-label="OneDay — back to dashboard" />
            <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-zinc-400">OneDay</span>
          </div>
          <motion.h1 
            key={greeting}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight text-white"
          >
            {greeting}
          </motion.h1>
          <div className="flex flex-wrap items-center gap-2.5 mt-2">
            <p className="text-zinc-400 text-xs font-mono uppercase tracking-wider font-medium">
              {today}
            </p>
            {equippedTitle && (
              <>
                <span className="w-1 h-1 rounded-full bg-zinc-700" />
                <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-medium uppercase tracking-wider text-zinc-300 bg-white/[0.04] border border-white/[0.08] px-2.5 py-0.5 rounded-full">
                  <Shield size={10} aria-hidden="true" className="text-zinc-400" />
                  <span>{equippedTitle}</span>
                </span>
              </>
            )}
          </div>
        </div>
      </header>

      {/* MOTIVATIONAL QUOTE */}
      <div data-tour="dashboard-quote" className="w-full">
        <MotivationalQuote />
      </div>

      {/* BENTO GRID: STATS */}
      <div data-tour="streak-xp" className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4 w-full relative z-10">
        
        {/* Card 1: Today's Progress */}
        <motion.div 
          whileHover={{ y: -2, borderColor: "#383838" }}
          className="bg-[#111111] border border-[#222222] p-5 sm:p-6 rounded-2xl flex flex-col justify-between select-none relative overflow-hidden transition-all duration-200 shadow-sm min-h-[160px]"
        >
          {/* Gold accent wash */}
          <div className="absolute inset-0 bg-gradient-to-br from-amber-500/[0.07] via-transparent to-transparent pointer-events-none" aria-hidden="true" />
          <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-amber-400/50 to-transparent" aria-hidden="true" />
          {/* Top Row: Icon + Pill */}
          <div className="flex justify-between items-center mb-4 relative z-10">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400">
              <CheckCircle2 size={18} aria-hidden="true" className="text-amber-400 stroke-[2]" />
            </div>
            <span className="text-[10px] font-mono font-medium uppercase tracking-widest text-zinc-400 bg-white/[0.04] border border-white/[0.06] px-2.5 py-1 rounded-md">
              Today
            </span>
          </div>

          {/* Bottom Content: Number + Subtitle + Thin Progress Bar */}
          <div className="relative z-10 space-y-2.5">
            <div>
              <div className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight font-sans tabular-nums">
                {completionPercentage}%
              </div>
              <div className="text-[11px] font-mono uppercase text-zinc-400 tracking-wider mt-1">
                {completedToday} of {totalHabits} Completed
              </div>
            </div>
            <div className="w-full h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-400 rounded-full transition-all duration-500 shadow-[0_0_10px_rgba(245,158,11,0.35)]"
                style={{ width: `${Math.min(100, Math.max(0, completionPercentage))}%` }}
              />
            </div>
          </div>
        </motion.div>

        {/* Card 2: Streak */}
        <motion.div 
          whileHover={{ y: -2, borderColor: "#383838" }}
          className="bg-[#111111] border border-[#222222] p-5 sm:p-6 rounded-2xl flex flex-col justify-between select-none relative overflow-hidden transition-all duration-200 shadow-sm min-h-[160px]"
        >
          {/* Top Row: Icon + Pill */}
          <div className="flex justify-between items-center mb-4 relative z-10">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-zinc-300">
              {isFrozen ? (
                <Snowflake size={18} aria-hidden="true" className="text-cyan-300 stroke-[2]" />
              ) : (
                <Flame size={18} aria-hidden="true" className="text-zinc-300 stroke-[2]" />
              )}
            </div>
            <span className="text-[10px] font-mono font-medium uppercase tracking-widest text-zinc-400 bg-white/[0.04] border border-white/[0.06] px-2.5 py-1 rounded-md">
              {isFrozen ? "Protected" : longestStreak !== null ? `Best: ${longestStreak}d` : "Consistency"}
            </span>
          </div>

          {/* Bottom Content: Number + Subtitle + Thin Progress Bar */}
          <div className="relative z-10 space-y-2.5">
            <div>
              {isStreakLoading ? (
                <div className="text-2xl sm:text-3xl font-extrabold text-white/50 tracking-tight font-sans">
                  Loading...
                </div>
              ) : (
                <div className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight font-sans tabular-nums">
                  {activeStreak} <span className="text-base sm:text-lg text-zinc-400 font-bold uppercase tracking-wider font-mono">{activeStreak === 1 ? 'Day' : 'Days'}</span>
                </div>
              )}
              <div className="text-[11px] font-mono uppercase text-zinc-400 tracking-wider mt-1">
                {isFrozen ? "Streak Shield Active" : "Current Momentum"}
              </div>
            </div>
            <div className="w-full h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
              <div 
                className={`h-full rounded-full transition-all duration-500 ${isFrozen ? "bg-cyan-400" : "bg-white"}`}
                style={{ width: `${Math.min(100, Math.max(activeStreak > 0 ? 8 : 0, (activeStreak / 30) * 100))}%` }}
              />
            </div>
          </div>
        </motion.div>

        {/* Card 3: Level & XP */}
        <motion.div 
          role="button"
          tabIndex={0}
          aria-label={`Level ${currentLevel}, ${currentXP} XP total. Tap to view progress and achievements.`}
          onClick={() => {
            if (typeof window !== "undefined") {
              window.history.pushState({}, "", "/settings/progress");
              notifyRouteChange();
              window.dispatchEvent(new PopStateEvent("popstate"));
            }
            setActiveTab("settings");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              if (typeof window !== "undefined") {
                window.history.pushState({}, "", "/settings/progress");
                notifyRouteChange();
                window.dispatchEvent(new PopStateEvent("popstate"));
              }
              setActiveTab("settings");
            }
          }}
          whileHover={{ y: -2, borderColor: "#383838" }}
          animate={xpPop ? { scale: [1, 1.015, 1], borderColor: ["#222222", "rgba(255,255,255,0.3)", "#222222"] } : {}}
          transition={{ duration: 0.3 }}
          className="bg-[#111111] border border-[#222222] p-5 sm:p-6 rounded-2xl flex flex-col justify-between select-none relative overflow-hidden transition-all duration-200 shadow-sm min-h-[160px] cursor-pointer"
        >
          {/* Top Row: Icon + Pill */}
          <div className="flex justify-between items-center mb-4 relative z-10">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-zinc-300">
              <Trophy size={18} aria-hidden="true" className="text-zinc-300 stroke-[2]" />
            </div>
            <div className="flex items-center gap-1.5">
              {xpPop && (
                <motion.span
                  initial={{ scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-[10px] font-mono font-bold text-zinc-200 bg-white/10 px-1.5 py-0.5 rounded"
                >
                  +{currentXP - prevXp} XP
                </motion.span>
              )}
              <span className="text-[10px] font-mono font-medium uppercase tracking-widest text-zinc-400 bg-white/[0.04] border border-white/[0.06] px-2.5 py-1 rounded-md">
                Rank
              </span>
            </div>
          </div>

          {/* Bottom Content: Number & Subtitle + Circular Indicator */}
          <div className="relative z-10 space-y-2.5">
            <div className="flex items-end justify-between gap-2">
              <div>
                <div className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight font-sans tabular-nums">
                  Lvl {currentLevel}
                </div>
                <div className="text-[11px] font-mono uppercase text-zinc-400 tracking-wider mt-1">
                  {currentXP} XP Total
                </div>
              </div>
              <div 
                role="progressbar"
                aria-label={`Level ${currentLevel} progress: ${Math.round(progressPercentage)}% toward Level ${currentLevel + 1}`}
                aria-valuenow={Math.round(progressPercentage)}
                aria-valuemin={0}
                aria-valuemax={100}
                className="relative w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center shrink-0 mb-0.5"
              >
                <svg aria-hidden="true" className="w-full h-full transform -rotate-90" viewBox="0 0 44 44">
                  <defs>
                    <linearGradient id="rankGoldGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#f59e0b" />
                      <stop offset="50%" stopColor="#fde68a" />
                      <stop offset="100%" stopColor="#f59e0b" />
                    </linearGradient>
                  </defs>
                  <circle cx="22" cy="22" r="18" className="stroke-white/[0.08]" strokeWidth="2.5" fill="none" />
                  <circle
                    cx="22"
                    cy="22"
                    r="18"
                    stroke="url(#rankGoldGradient)"
                    strokeWidth="2.5"
                    fill="none"
                    strokeDasharray="113.1"
                    strokeDashoffset={113.1 - (113.1 * Math.min(100, Math.max(0, progressPercentage))) / 100}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="absolute text-[9px] font-mono font-bold text-amber-300 tabular-nums">
                  {Math.round(progressPercentage)}%
                </span>
              </div>
            </div>
            <div className="w-full h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-400 rounded-full transition-all duration-500 shadow-[0_0_10px_rgba(245,158,11,0.35)]"
                style={{ width: `${Math.min(100, Math.max(0, progressPercentage))}%` }}
              />
            </div>
          </div>
        </motion.div>

      </div>

      {/* TODAY'S MISSION (PRIMARY FOCUS) */}
      <div data-tour="today-mission" className="w-full relative z-10">
        <motion.div 
          whileHover={{ borderColor: "#2e2e2e" }}
          className="w-full bg-[#111111] border border-[#222222] rounded-2xl p-5 sm:p-7 transition-all duration-200 shadow-sm relative overflow-hidden"
        >
          <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-amber-400/45 to-transparent pointer-events-none" aria-hidden="true" />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
            <div>
              <h2 className="text-xs font-mono font-bold uppercase tracking-widest text-zinc-300">
                TODAY'S MISSION
              </h2>
              {isFrozen && (
                <p className="text-[11px] text-cyan-300 font-mono flex items-center gap-1.5 mt-1">
                  <Lock size={11} aria-hidden="true" className="text-cyan-400" />
                  <span>HABITS PAUSED · Your streak is protected while Streak Freeze is active.</span>
                </p>
              )}
            </div>
            {totalHabits > 0 && (
              <span className={`text-[10px] font-mono uppercase font-medium tracking-wider px-2.5 py-1 rounded-md border self-start sm:self-auto ${
                isFrozen
                  ? "text-cyan-300 bg-cyan-950/40 border-cyan-500/30"
                  : "text-zinc-300 bg-white/[0.04] border-white/[0.08]"
              }`}>
                {completedToday}/{totalHabits} {isFrozen ? "Completed (Paused)" : "Done"}
              </span>
            )}
            {stats.isRestDay && (
              <span className="text-[10px] font-mono uppercase font-black tracking-wider px-2.5 py-1 rounded-md border text-amber-300 bg-amber-500/10 border-amber-500/20 self-start sm:self-auto">
                REST DAY
              </span>
            )}
          </div>
          
          {stats.hasNoActiveHabits ? (
            /* STATE A: NO ACTIVE HABITS */
            <div className="py-12 text-center bg-white/[0.01] rounded-2xl border border-white/5 border-dashed flex flex-col items-center justify-center px-4">
              <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-4">
                <Activity size={24} aria-hidden="true" className="text-slate-500" />
              </div>
              <p className="text-slate-300 font-black uppercase tracking-[0.15em] text-xs mb-2">
                NO ACTIVE HABITS
              </p>
              <p className="text-slate-500 text-[11px] max-w-xs mx-auto leading-relaxed mb-6 font-medium">
                Establish your first tracking habit to activate your daily execution feed.
              </p>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => setActiveTab("habits")}
                className="py-3 px-6 bg-white text-black font-black uppercase tracking-wider text-[10px] rounded-xl shadow-lg transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <Plus size={14} strokeWidth={3} aria-hidden="true" />
                Create Habit
              </motion.button>
            </div>
          ) : stats.isRestDay ? (
            /* STATE B: REST DAY */
            <div className="py-12 text-center bg-white/[0.01] rounded-2xl border border-white/5 border-dashed flex flex-col items-center justify-center px-4">
              <div className="w-14 h-14 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center justify-center mb-4 text-amber-400">
                <Coffee size={24} strokeWidth={2} aria-hidden="true" />
              </div>
              <p className="text-amber-300 font-black uppercase tracking-[0.2em] text-xs mb-2">
                REST DAY
              </p>
              <p className="text-slate-200 text-xs font-bold mb-1">
                No habits scheduled for today.
              </p>
              <p className="text-slate-500 text-[11px] max-w-xs mx-auto leading-relaxed font-medium">
                Enjoy the recovery. Come back tomorrow and keep building. Your system is still here when you're ready.
              </p>
            </div>
          ) : (
            /* STATE C: HABITS SCHEDULED TODAY */
            <HabitList previewMode />
          )}
        </motion.div>
      </div>

      {/* Level Up Authoritative Event Modal (Requirements 4, 6, 7, 8, 14) */}
      <AnimatePresence>
        {activeLevelUpEvent && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/90 backdrop-blur-md"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 30 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 30 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="relative bg-[#0c0c0c] border border-amber-500/35 rounded-3xl p-8 max-w-sm w-full shadow-[0_0_50px_rgba(245,158,11,0.25)] space-y-6 z-10 text-center overflow-hidden"
            >
              <div className="absolute inset-0 bg-gradient-to-b from-amber-500/10 via-transparent to-transparent pointer-events-none" />
              <div className="w-16 h-16 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-center mx-auto text-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.15)]">
                <Trophy size={32} strokeWidth={2.5} aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <div className="text-[10px] font-black tracking-widest text-amber-400 uppercase">PROTOCOL UPGRADE</div>
                <h3 className="text-2xl font-black tracking-tighter text-white uppercase">Level {activeLevelUpEvent.level} Unlocked</h3>
                <p className="text-slate-400 text-xs leading-relaxed max-w-[240px] mx-auto">
                  {activeLevelUpEvent.message || "Your commitment is registering at elite level. Keep backing up your claims with daily execution."}
                </p>
              </div>
              <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-4 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Upgrade Bonus</span>
                <span className="text-xs font-black text-amber-400">
                  {activeLevelUpEvent.bonus || activeLevelUpEvent.upgradeBonus || activeLevelUpEvent.reward || "+100 Max Capacity"}
                </span>
              </div>
              {levelUpError && (
                <div className="text-red-400 text-xs font-semibold bg-red-500/10 border border-red-500/20 rounded-xl p-2.5">
                  {levelUpError}
                </div>
              )}
              <motion.button
                whileTap={{ scale: 0.97 }}
                onClick={() => acknowledgeActiveLevelUpEvent()}
                disabled={isAcknowledgingLevelUp}
                className="w-full bg-white hover:bg-slate-200 text-black font-black uppercase tracking-widest text-xs py-4 rounded-xl h-12 transition-all cursor-pointer shadow-lg disabled:opacity-50 disabled:cursor-wait"
              >
                {isAcknowledgingLevelUp ? "Syncing..." : "Accept Progression"}
              </motion.button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}

export default DashboardScreen;
