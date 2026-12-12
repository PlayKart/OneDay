import React, { useState, useMemo, useEffect } from "react";
import { useStore } from "../store/useStore";
import { Habit } from "../types";
import { getTodayDateString, isHabitScheduledForDate } from "../lib/habitUtils";
import { getHabitColorTheme, getHabitIconComponent, resolveHabitCategory as resolveGlobalHabitCategory } from "../lib/habitIcons";
import { isUserFrozen } from "../utils/freezeUtils";
import { toDisplayDifficulty, getXpForDifficulty } from "../utils";
import {
  TrendingUp,
  Award,
  Calendar,
  CheckCircle2,
  Sparkles,
  BarChart3,
  Flame,
  Target,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  Layers,
  Loader2,
  AlertTriangle,
  Info,
  Clock,
  ShieldAlert,
  Snowflake,
  Check,
  Minus,
  Lock,
} from "lucide-react";

type Timeframe = 7 | 14 | 30;

interface DayData {
  dateStr: string; // "YYYY-MM-DD"
  displayDate: string; // "Aug 15"
  dayName: string; // "Mon"
  fullDayName: string; // "Monday"
  hasData: boolean; // false if before user analytics start date
  completedCount: number;
  totalScheduled: number;
  completionRate: number | null; // null if !hasData or totalScheduled === 0
  completedHabits: string[];
}

interface DayOfWeekData {
  dayName: string;
  avgPercentage: number | null; // null if totalScheduled === 0
  totalCompleted: number;
  totalScheduled: number;
  sampleDaysCount: number;
}

interface CategoryData {
  name: string;
  count: number;
  scheduled: number;
  percentage: number; // check-in share %
  reliability: number | null; // null if scheduled === 0
  color: string;
}

interface MaturityState {
  level: "0" | "1-6" | "7-13" | "14-29" | "30+";
  title: string;
  label: string;
  badgeBg: string;
  badgeText: string;
}

export function HabitTrendsView() {
  const { habits, user } = useStore();
  const userFrozen = isUserFrozen(user);
  const [timeframe, setTimeframe] = useState<Timeframe>(30);
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Load analytics and sync with backend on mount & timeframe changes
  const loadAnalytics = async () => {
    setIsRefreshing(true);
    setError(null);
    try {
      await useStore.getState().refreshFromBackend();
    } catch (err: any) {
      console.error("[30DAY_TRENDS] Error syncing trends from backend:", err);
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        "Could not load discipline analytics from the server.";
      setError(msg);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [timeframe]);

  const safeHabits: Habit[] = useMemo(
    () => (Array.isArray(habits) ? habits.filter(Boolean) : []),
    [habits]
  );

  // 1. Determine the authoritative earliest analytics start date
  const analyticsStartDate = useMemo(() => {
    const dates: string[] = [];

    // User account creation date
    const rawUserCreated = user?.createdAt || (user as any)?.created_at || (user as any)?.joinedAt;
    if (rawUserCreated) {
      const d = new Date(rawUserCreated);
      if (!isNaN(d.getTime())) {
        dates.push(getTodayDateString(d));
      }
    }

    // Earliest habit creation date or earliest completion date
    safeHabits.forEach((h) => {
      const rawHabitCreated = h.createdAt || (h as any)?.created_at;
      if (rawHabitCreated) {
        const d = new Date(rawHabitCreated);
        if (!isNaN(d.getTime())) {
          dates.push(getTodayDateString(d));
        }
      }
      if (Array.isArray(h.completedDates)) {
        h.completedDates.forEach((cd) => {
          if (typeof cd === "string" && /^\d{4}-\d{2}-\d{2}$/.test(cd.trim())) {
            dates.push(cd.trim());
          }
        });
      }
    });

    const todayStr = getTodayDateString(new Date());

    if (dates.length === 0) {
      return todayStr;
    }

    dates.sort();
    const earliest = dates[0];
    return earliest > todayStr ? todayStr : earliest;
  }, [user, safeHabits]);

  // 2. Generate date range data for past 30 calendar days ending today (exact 30-day window: 29 days ago -> today)
  const dailyData: DayData[] = useMemo(() => {
    const result: DayData[] = [];
    const now = new Date();

    for (let i = 29; i >= 0; i--) {
      try {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const dateStr = getTodayDateString(d);

        const displayDate = d.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        });
        const dayName = d.toLocaleDateString("en-US", { weekday: "short" });
        const fullDayName = d.toLocaleDateString("en-US", { weekday: "long" });

        const hasData = dateStr >= analyticsStartDate;

        if (!hasData) {
          result.push({
            dateStr,
            displayDate,
            dayName,
            fullDayName,
            hasData: false,
            completedCount: 0,
            totalScheduled: 0,
            completionRate: null, // NO DATA
            completedHabits: [],
          });
          continue;
        }

        // Find scheduled habits for this date
        const scheduledHabits = safeHabits.filter((h) => {
          if (!h) return false;
          try {
            return isHabitScheduledForDate(h, d);
          } catch {
            return false;
          }
        });
        const totalScheduled = scheduledHabits.length;

        // Completed habits on this date
        const completedList: string[] = [];
        scheduledHabits.forEach((h) => {
          if (!h) return;
          try {
            if (Array.isArray(h.completedDates) && h.completedDates.includes(dateStr)) {
              completedList.push(h.name || "Unnamed Habit");
            } else if (i === 0 && h.completedToday) {
              completedList.push(h.name || "Unnamed Habit");
            }
          } catch {}
        });

        const completedCount = completedList.length;
        const completionRate =
          totalScheduled === 0 ? null : Math.round((completedCount / totalScheduled) * 100);

        result.push({
          dateStr,
          displayDate,
          dayName,
          fullDayName,
          hasData: true,
          completedCount,
          totalScheduled,
          completionRate,
          completedHabits: completedList,
        });
      } catch (err) {
        console.warn(`[30DAY_TRENDS] Error calculating day index ${i}:`, err);
      }
    }

    return result;
  }, [safeHabits, analyticsStartDate]);

  // Count available days in 30-day window
  const availableDaysCount = useMemo(() => {
    return dailyData.filter((d) => d.hasData).length;
  }, [dailyData]);

  // Data Maturity State
  const maturityState: MaturityState = useMemo(() => {
    if (availableDaysCount <= 0) {
      return {
        level: "0",
        title: "NO ANALYTICS DATA",
        label: "0 DAYS OF DATA",
        badgeBg: "bg-slate-500/10 border-slate-500/20",
        badgeText: "text-slate-400",
      };
    }
    if (availableDaysCount < 7) {
      return {
        level: "1-6",
        title: "EARLY INSIGHTS",
        label: `${availableDaysCount} ${availableDaysCount === 1 ? "DAY" : "DAYS"} OF DATA`,
        badgeBg: "bg-amber-500/10 border-amber-500/20",
        badgeText: "text-amber-400",
      };
    }
    if (availableDaysCount < 14) {
      return {
        level: "7-13",
        title: "7-DAY INSIGHTS",
        label: `${availableDaysCount} DAYS OF DATA`,
        badgeBg: "bg-cyan-500/10 border-cyan-500/20",
        badgeText: "text-cyan-400",
      };
    }
    if (availableDaysCount < 30) {
      return {
        level: "14-29",
        title: "14-DAY INSIGHTS",
        label: `${availableDaysCount} DAYS OF DATA`,
        badgeBg: "bg-neutral-500/10 border-neutral-500/20",
        badgeText: "text-neutral-400",
      };
    }
    return {
      level: "30+",
      title: "FULL 30-DAY INSIGHTS",
      label: "30 DAYS OF DATA",
      badgeBg: "bg-emerald-500/10 border-emerald-500/20",
      badgeText: "text-emerald-400",
    };
  }, [availableDaysCount]);

  // Filtered dataset according to timeframe selection (7, 14, or 30 days)
  const filteredDailyData = useMemo(() => {
    if (!Array.isArray(dailyData) || dailyData.length === 0) return [];
    return dailyData.slice(Math.max(0, dailyData.length - timeframe));
  }, [dailyData, timeframe]);

  // Overall statistics with weighted occurrences & velocity validation
  const stats = useMemo(() => {
    const validDataDays = filteredDailyData.filter((d) => d.hasData);
    const validScheduledDays = validDataDays.filter((d) => d.totalScheduled > 0);

    const totalScheduled = validScheduledDays.reduce((acc, curr) => acc + curr.totalScheduled, 0);
    const totalCompleted = validScheduledDays.reduce((acc, curr) => acc + curr.completedCount, 0);

    const overallRate = totalScheduled === 0 ? null : Math.round((totalCompleted / totalScheduled) * 100);

    // Velocity / Period comparison logic
    let rateDiff: number | null = null;
    let canCompareVelocity = false;

    // Hide period-over-period velocity for 7-day timeframe (cannot divide 7 into equal whole-day groups)
    if (timeframe === 14 || timeframe === 30) {
      const halfLen = timeframe / 2; // 7 for 14-day, 15 for 30-day
      const recentData = filteredDailyData.slice(halfLen);
      const olderData = filteredDailyData.slice(0, halfLen);

      const recentValidScheduled = recentData.filter((d) => d.hasData && d.totalScheduled > 0);
      const olderValidScheduled = olderData.filter((d) => d.hasData && d.totalScheduled > 0);

      if (recentValidScheduled.length > 0 && olderValidScheduled.length > 0) {
        const recentScheduled = recentValidScheduled.reduce((acc, curr) => acc + curr.totalScheduled, 0);
        const recentCompleted = recentValidScheduled.reduce((acc, curr) => acc + curr.completedCount, 0);

        const olderScheduled = olderValidScheduled.reduce((acc, curr) => acc + curr.totalScheduled, 0);
        const olderCompleted = olderValidScheduled.reduce((acc, curr) => acc + curr.completedCount, 0);

        if (recentScheduled > 0 && olderScheduled > 0) {
          const recentRate = Math.round((recentCompleted / recentScheduled) * 100);
          const olderRate = Math.round((olderCompleted / olderScheduled) * 100);
          rateDiff = recentRate - olderRate;
          canCompareVelocity = true;
        }
      }
    }

    return {
      totalScheduled,
      totalCompleted,
      overallRate,
      rateDiff,
      canCompareVelocity,
      validDaysCount: validDataDays.length,
    };
  }, [filteredDailyData, timeframe]);

  // Day-of-week pattern breakdown (Mon-Sun) considering only available data
  const dayOfWeekPattern: DayOfWeekData[] = useMemo(() => {
    const daysOrder = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const map: Record<string, { completed: number; scheduled: number; sampleDaysCount: number }> = {};

    daysOrder.forEach((d) => {
      map[d] = { completed: 0, scheduled: 0, sampleDaysCount: 0 };
    });

    dailyData.forEach((day) => {
      if (day.hasData && map[day.dayName]) {
        map[day.dayName].completed += day.completedCount;
        map[day.dayName].scheduled += day.totalScheduled;
        map[day.dayName].sampleDaysCount += 1;
      }
    });

    return daysOrder.map((d) => {
      const item = map[d];
      const avgPercentage =
        item.scheduled === 0 ? null : Math.round((item.completed / item.scheduled) * 100);
      return {
        dayName: d,
        avgPercentage,
        totalCompleted: item.completed,
        totalScheduled: item.scheduled,
        sampleDaysCount: item.sampleDaysCount,
      };
    });
  }, [dailyData]);

  // Best performing day (Requires sufficient scheduled occurrences: totalScheduled >= 2 && totalCompleted >= 1)
  const bestDay = useMemo(() => {
    if (!Array.isArray(dayOfWeekPattern) || dayOfWeekPattern.length === 0) return null;
    const eligible = dayOfWeekPattern.filter(
      (d) => d.avgPercentage !== null && d.totalScheduled >= 2 && d.totalCompleted >= 1
    );
    if (eligible.length === 0) return null;

    eligible.sort((a, b) => {
      if (b.avgPercentage! !== a.avgPercentage!) {
        return b.avgPercentage! - a.avgPercentage!;
      }
      return b.totalCompleted - a.totalCompleted;
    });

    return eligible[0];
  }, [dayOfWeekPattern]);

  // Category normalization and resolution (Main categories)
  const resolveHabitCategory = (h: Habit): string => {
    if (!h) return "Lifestyle";
    const raw = String(h.category || "").trim().toLowerCase();

    if (raw === "sports" || raw.includes("sport") || raw === "cricket" || raw === "football" || raw === "basketball" || raw === "tennis" || raw === "badminton" || raw === "swimming" || raw === "running" || raw === "cycling") {
      return "Sports";
    }
    if (raw === "studies" || raw === "study" || raw.includes("studi") || raw === "subject" || raw === "mathematics" || raw === "science" || raw === "academic") {
      return "Studies";
    }
    if (raw.includes("fitness") || raw.includes("health") || raw === "gym" || raw === "workout" || raw.includes("nutrition")) {
      return "Health & Fitness";
    }
    if (raw.includes("mind") || raw.includes("focus") || raw.includes("meditat") || raw === "journal" || raw === "mental") {
      return "Mind & Focus";
    }
    if (raw.includes("productiv") || raw.includes("work") || raw.includes("code") || raw.includes("finance")) {
      return "Productivity";
    }

    return "Lifestyle";
  };

  const CATEGORY_COLORS: Record<string, string> = {
    "Sports": "#10b981",            // Emerald
    "Studies": "#3b82f6",           // Blue
    "Health & Fitness": "#14b8a6", // Teal
    "Mind & Focus": "#06b6d4",     // Cyan
    "Productivity": "#a3a3a3",     // neutral
    "Lifestyle": "#f59e0b",        // Amber
  };

  const categoryData: CategoryData[] = useMemo(() => {
    const completedCounts: Record<string, number> = {
      "Sports": 0, "Studies": 0, "Health & Fitness": 0,
      "Mind & Focus": 0, "Productivity": 0, "Lifestyle": 0,
    };
    const scheduledCounts: Record<string, number> = {
      "Sports": 0, "Studies": 0, "Health & Fitness": 0,
      "Mind & Focus": 0, "Productivity": 0, "Lifestyle": 0,
    };

    let totalCategoryCompletions = 0;

    dailyData.forEach((day) => {
      if (!day.hasData) return;

      safeHabits.forEach((h) => {
        if (!h) return;
        const d = new Date(day.dateStr + "T12:00:00");
        let isScheduled = false;
        try {
          isScheduled = isHabitScheduledForDate(h, d);
        } catch {
          isScheduled = false;
        }

        if (isScheduled) {
          const cat = resolveHabitCategory(h);
          if (scheduledCounts[cat] !== undefined) {
            scheduledCounts[cat]++;
          }

          let completedOnThisDay = false;
          if (Array.isArray(h.completedDates) && h.completedDates.includes(day.dateStr)) {
            completedOnThisDay = true;
          } else if (day.dateStr === dailyData[dailyData.length - 1]?.dateStr && h.completedToday) {
            completedOnThisDay = true;
          }

          if (completedOnThisDay) {
            if (completedCounts[cat] !== undefined) {
              completedCounts[cat]++;
              totalCategoryCompletions++;
            }
          }
        }
      });
    });

    const orderedCategories = ["Sports", "Studies", "Health & Fitness", "Mind & Focus", "Productivity", "Lifestyle"];
    return orderedCategories.map((name) => {
      const completed = completedCounts[name] || 0;
      const scheduled = scheduledCounts[name] || 0;
      const reliability = scheduled === 0 ? null : Math.round((completed / scheduled) * 100);

      return {
        name,
        count: completed,
        scheduled,
        percentage: totalCategoryCompletions === 0 ? 0 : Math.round((completed / totalCategoryCompletions) * 100),
        reliability,
        color: CATEGORY_COLORS[name] || "#64748b",
      };
    });
  }, [safeHabits, dailyData]);

  const totalCategoryCheckIns = useMemo(() => {
    return categoryData.reduce((sum, item) => sum + item.count, 0);
  }, [categoryData]);

  // Aggregate sports and studies specific habits for detailed trend rendering
  const sportsAndStudiesMetrics = useMemo(() => {
    const list = safeHabits.filter((h) => {
      const cat = resolveHabitCategory(h);
      return cat === "Sports" || cat === "Studies";
    });

    return list.map((h) => {
      let completedCount = 0;
      let scheduledCount = 0;

      dailyData.forEach((day) => {
        if (!day.hasData) return;

        const d = new Date(day.dateStr + "T12:00:00");
        let isScheduled = false;
        try {
          isScheduled = isHabitScheduledForDate(h, d);
        } catch {
          isScheduled = false;
        }

        if (isScheduled) {
          scheduledCount++;
          let completedOnThisDay = false;
          if (Array.isArray(h.completedDates) && h.completedDates.includes(day.dateStr)) {
            completedOnThisDay = true;
          } else if (day.dateStr === dailyData[dailyData.length - 1]?.dateStr && h.completedToday) {
            completedOnThisDay = true;
          }

          if (completedOnThisDay) {
            completedCount++;
          }
        }
      });

      const reliability = scheduledCount === 0 ? null : Math.round((completedCount / scheduledCount) * 100);
      const resolvedCat = resolveGlobalHabitCategory(h) || resolveHabitCategory(h);

      return {
        id: h.id,
        name: h.name,
        category: resolvedCat,
        completedCount,
        scheduledCount,
        reliability,
        color: getHabitColorTheme(h.color || h.category, h.name).text,
      };
    });
  }, [safeHabits, dailyData]);

  return (
    <div className="w-full space-y-6">
      {/* ERROR HEADER CARD — Server Sync Failures */}
      {error && (
        <div className="p-5 bg-red-950/20 border border-red-500/35 rounded-3xl text-center space-y-4 max-w-lg mx-auto backdrop-blur-xl">
          <div className="w-12 h-12 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-center justify-center text-red-400 mx-auto">
            <AlertTriangle size={24} />
          </div>
          <div className="space-y-1">
            <h4 className="text-white font-extrabold uppercase tracking-widest text-xs">Analytics Sync Failed</h4>
            <p className="text-red-300 text-xs leading-relaxed">
              {error}
            </p>
          </div>
          <button
            type="button"
            onClick={loadAnalytics}
            disabled={isRefreshing}
            className="px-4 py-2 bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 hover:border-red-500/60 rounded-xl text-xs font-bold text-red-200 transition-all cursor-pointer inline-flex items-center gap-2 focus:outline-none"
          >
            {isRefreshing ? <Loader2 size={12} className="animate-spin" /> : null}
            <span>Retry Connection</span>
          </button>
        </div>
      )}

      {/* HEADER ROW, MATURITY BADGE & TIMEFRAME SELECTOR */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white/[0.02] border border-white/5 p-5 rounded-3xl backdrop-blur-xl">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
              <BarChart3 size={18} aria-hidden="true" />
            </div>
            <h2 className="text-xl font-black text-white tracking-tight">30-Day Discipline Trends</h2>
            <span className={`text-[10px] font-mono font-black uppercase px-2.5 py-1 rounded-lg border ${maturityState.badgeBg} ${maturityState.badgeText}`}>
              {maturityState.title} ({maturityState.label})
            </span>
          </div>
          <p className="text-slate-400 text-xs mt-1.5">
            Analyze your consistency patterns, peak discipline days, and completion velocity based on actual available data.
          </p>
        </div>

        {/* Timeframe Selector */}
        <div role="tablist" aria-label="Discipline trends timeframe" className="flex items-center bg-black/40 border border-white/10 p-1 rounded-2xl">
          {([7, 14, 30] as Timeframe[]).map((tf) => (
            <button
              key={tf}
              type="button"
              role="tab"
              aria-selected={timeframe === tf}
              aria-label={`${tf} days timeframe`}
              onClick={() => setTimeframe(tf)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer focus:outline-none ${
                timeframe === tf
                  ? "bg-white text-black shadow-lg"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {tf} Days
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 1: METRIC SUMMARY CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Discipline Score */}
        <div className="bg-white/[0.03] border border-white/5 p-4 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider">
              Avg Discipline
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Target size={14} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-white">
              {stats.overallRate !== null ? `${stats.overallRate}%` : "NO DATA"}
            </div>
            <div className="flex items-center gap-1 text-[10px] font-bold mt-1">
              {stats.canCompareVelocity && stats.rateDiff !== null ? (
                stats.rateDiff >= 0 ? (
                  <span className="text-emerald-400 flex items-center gap-0.5">
                    <ArrowUpRight size={12} /> +{stats.rateDiff}% vs prev period
                  </span>
                ) : (
                  <span className="text-rose-400 flex items-center gap-0.5">
                    <ArrowDownRight size={12} /> {stats.rateDiff}% vs prev period
                  </span>
                )
              ) : (
                <span className="text-slate-500 flex items-center gap-0.5 font-mono">
                  <Info size={11} /> N/A (Requires 14+ days)
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Card 2: Total Check-Ins */}
        <div className="bg-white/[0.03] border border-white/5 p-4 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider">
              Total Check-Ins
            </span>
            <div className="w-7 h-7 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
              <CheckCircle2 size={14} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-white">{stats.totalCompleted}</div>
            <div className="text-[10px] font-medium text-slate-400 mt-1">
              Out of {stats.totalScheduled} scheduled ({stats.validDaysCount} days)
            </div>
          </div>
        </div>

        {/* Card 3: Best Day of Week */}
        <div className="bg-white/[0.03] border border-white/5 p-4 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider">
              Peak Discipline
            </span>
            <div className="w-7 h-7 rounded-lg bg-neutral-500/10 border border-neutral-500/20 flex items-center justify-center text-neutral-400">
              <Award size={14} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-xl font-black text-white">
              {bestDay ? bestDay.dayName : "NOT ENOUGH DATA"}
            </div>
            <div className="text-[10px] font-bold text-neutral-400 mt-1">
              {bestDay
                ? `${bestDay.avgPercentage}% rate (${bestDay.totalCompleted}/${bestDay.totalScheduled})`
                : "Requires 2+ scheduled sessions"}
            </div>
          </div>
        </div>

        {/* Card 4: Active Streak */}
        <div className="bg-white/[0.03] border border-white/5 p-4 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider">
              Active Streak
            </span>
            <div className="w-7 h-7 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-400">
              <Flame size={14} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-white">
              {user?.currentStreak ?? user?.streak ?? 0} <span className="text-xs font-bold text-slate-500">Days</span>
            </div>
            <div className="text-[10px] font-medium text-slate-400 mt-1">
              Keep momentum strong
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: COMPLETION VELOCITY TIMELINE */}
      <div className="bg-white/[0.02] border border-white/5 p-5 rounded-3xl backdrop-blur-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-6">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
              <Activity size={16} aria-hidden="true" className="text-cyan-400" />
              Completion Velocity ({timeframe} Days)
            </h3>
            <p className="text-[11px] text-slate-400">
              Daily habit completion percentage with 80% discipline benchmark. Unavailable dates render as NO DATA.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-bold text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
              Completion Rate %
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-emerald-400" />
              80% Benchmark
            </span>
          </div>
        </div>

        {/* Velocity Chart Bars */}
        <div className="w-full">
          {filteredDailyData.length > 0 ? (
            <div className="space-y-3">
              <div className="relative h-44 w-full bg-black/20 border border-white/5 rounded-2xl p-3 flex items-end justify-between gap-1 sm:gap-2">
                {/* 80% Benchmark line */}
                <div
                  className="absolute left-0 right-0 border-b border-emerald-500/40 border-dashed pointer-events-none z-10"
                  style={{ bottom: "80%" }}
                >
                  <span className="absolute right-2 -top-4 text-[9px] font-mono font-bold text-emerald-400 bg-[#0c0d12]/90 px-1.5 py-0.5 rounded border border-emerald-500/30">
                    80% Target
                  </span>
                </div>

                {filteredDailyData.map((d, idx) => {
                  const isHovered = hoveredDayIdx === idx;

                  // 1. Unavailable date (NO DATA)
                  if (!d.hasData) {
                    return (
                      <div
                        key={idx}
                        role="img"
                        aria-label={`${d.fullDayName}, ${d.displayDate}: No data available yet (before account or habit start)`}
                        onMouseEnter={() => setHoveredDayIdx(idx)}
                        onMouseLeave={() => setHoveredDayIdx(null)}
                        className="flex-1 flex flex-col items-center h-full justify-end relative group/day cursor-pointer min-w-0"
                      >
                        {isHovered && (
                          <div className="absolute -top-16 z-30 bg-[#0c0d12] border border-white/20 text-white rounded-xl p-2 shadow-2xl text-[10px] whitespace-nowrap pointer-events-none">
                            <div className="font-bold text-slate-400">{d.fullDayName}, {d.displayDate}</div>
                            <div className="text-slate-500 italic">NO DATA YET (Before account/habit start)</div>
                          </div>
                        )}
                        <div className="w-full max-w-[20px] h-[6%] rounded-t-md bg-white/[0.02] border border-dashed border-white/10" />
                      </div>
                    );
                  }

                  // 2. Available date but 0 scheduled habits
                  if (d.totalScheduled === 0) {
                    return (
                      <div
                        key={idx}
                        role="img"
                        aria-label={`${d.fullDayName}, ${d.displayDate}: 0 habits scheduled`}
                        onMouseEnter={() => setHoveredDayIdx(idx)}
                        onMouseLeave={() => setHoveredDayIdx(null)}
                        className="flex-1 flex flex-col items-center h-full justify-end relative group/day cursor-pointer min-w-0"
                      >
                        {isHovered && (
                          <div className="absolute -top-16 z-30 bg-[#0c0d12] border border-white/20 text-white rounded-xl p-2 shadow-2xl text-[10px] whitespace-nowrap pointer-events-none">
                            <div className="font-bold text-slate-300">{d.fullDayName}, {d.displayDate}</div>
                            <div className="text-slate-400">0 habits scheduled on this day</div>
                          </div>
                        )}
                        <div className="w-full max-w-[20px] h-[6%] rounded-t-md bg-white/5 border border-white/5" />
                      </div>
                    );
                  }

                  // 3. Available date with scheduled habits
                  const rate = d.completionRate ?? 0;
                  const barHeight = Math.max(rate, 6);
                  const barColor =
                    rate >= 80
                      ? "bg-gradient-to-t from-emerald-600 to-emerald-400 border-emerald-300/40"
                      : rate >= 50
                      ? "bg-gradient-to-t from-cyan-600 to-cyan-400 border-cyan-300/40"
                      : rate > 0
                      ? "bg-gradient-to-t from-amber-600 to-amber-400 border-amber-300/40"
                      : "bg-gradient-to-t from-rose-700 to-rose-500 border-rose-400/50 shadow-[0_0_8px_rgba(244,63,94,0.3)]";

                  return (
                    <div
                      key={idx}
                      role="img"
                      aria-label={`${d.fullDayName}, ${d.displayDate}: ${d.completedCount} of ${d.totalScheduled} completed (${rate}%)`}
                      onMouseEnter={() => setHoveredDayIdx(idx)}
                      onMouseLeave={() => setHoveredDayIdx(null)}
                      className="flex-1 flex flex-col items-center h-full justify-end relative group/day cursor-pointer min-w-0"
                    >
                      {isHovered && (
                        <div className="absolute -top-16 z-30 bg-[#0c0d12] border border-white/20 text-white rounded-xl p-2 shadow-2xl text-[10px] whitespace-nowrap pointer-events-none">
                          <div className="font-bold text-cyan-300">{d.fullDayName}, {d.displayDate}</div>
                          <div className="text-slate-200">
                            {d.completedCount} / {d.totalScheduled} Completed ({rate}%)
                          </div>
                        </div>
                      )}

                      <div
                        style={{ height: `${barHeight}%` }}
                        className={`w-full max-w-[20px] rounded-t-md transition-all duration-300 border-t ${barColor} ${
                          isHovered ? "ring-2 ring-white scale-105 shadow-[0_0_12px_rgba(6,182,212,0.5)]" : ""
                        }`}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Date ticks */}
              <div className="flex justify-between text-[10px] font-mono text-slate-500 px-2">
                <span>{filteredDailyData[0]?.displayDate}</span>
                <span>{filteredDailyData[Math.floor(filteredDailyData.length / 2)]?.displayDate}</span>
                <span>{filteredDailyData[filteredDailyData.length - 1]?.displayDate} (Today)</span>
              </div>
            </div>
          ) : (
            <div className="h-44 flex items-center justify-center text-xs text-slate-500 font-mono">
              No completion data recorded for this period.
            </div>
          )}
        </div>
      </div>

      {/* GRID: DAY-OF-WEEK PATTERN & CATEGORY BREAKDOWN */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* SECTION 3: DAY-OF-WEEK PATTERN */}
        <div className="bg-white/[0.02] border border-white/5 p-5 rounded-3xl backdrop-blur-xl flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <Calendar size={16} aria-hidden="true" className="text-neutral-400" />
                Day-of-Week Pattern Reliability
              </h3>
              <span className="text-[10px] font-mono font-bold text-neutral-400 bg-neutral-500/10 border border-neutral-500/20 px-2 py-0.5 rounded-full">
                {maturityState.label}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mb-5">
              Average completion rate grouped by day of the week across available days.
            </p>

            {/* Custom Interactive Day of Week Bars */}
            <div className="grid grid-cols-7 gap-1 sm:gap-2 pt-2">
              {dayOfWeekPattern.map((item, idx) => {
                const hasScheduled = item.avgPercentage !== null;
                const rate = item.avgPercentage ?? 0;
                const barHeight = hasScheduled ? Math.max(rate, 6) : 6;

                const isHigh = hasScheduled && rate >= 80;
                const isMid = hasScheduled && rate >= 50;
                const isLow = hasScheduled && rate > 0;
                const isZero = hasScheduled && rate === 0;

                const barFill = isHigh
                  ? "bg-gradient-to-t from-emerald-600 to-emerald-400 border border-emerald-300/40 shadow-[0_0_12px_rgba(16,185,129,0.25)]"
                  : isMid
                  ? "bg-gradient-to-t from-neutral-600 to-neutral-400 border border-neutral-300/40"
                  : isLow
                  ? "bg-gradient-to-t from-amber-600 to-amber-400 border border-amber-300/40"
                  : isZero
                  ? "bg-gradient-to-t from-rose-700 to-rose-500 border border-rose-400/50"
                  : "bg-white/5 border border-white/10";

                return (
                  <div
                    key={idx}
                    role="img"
                    aria-label={`${item.dayName}: ${hasScheduled ? `${rate}% average completion (${item.totalCompleted} of ${item.totalScheduled})` : "No data available"}`}
                    className="flex flex-col items-center group/dow transition-all duration-200"
                  >
                    {/* Percentage text */}
                    <span className="text-[10px] font-mono font-extrabold text-white mb-1.5">
                      {hasScheduled ? `${rate}%` : "—"}
                    </span>

                    {/* Bar Container Track */}
                    <div className="w-full h-28 bg-white/[0.02] border border-white/[0.06] rounded-xl flex flex-col justify-end p-1 relative overflow-hidden group-hover/dow:border-white/20 transition-all">
                      <div
                        style={{ height: `${barHeight}%` }}
                        className={`w-full rounded-lg transition-all duration-500 ${barFill} group-hover/dow:brightness-125`}
                      />
                    </div>

                    {/* Day label */}
                    <span className="text-[11px] font-black text-slate-300 uppercase tracking-wider mt-2 group-hover/dow:text-white">
                      {item.dayName}
                    </span>

                    {/* Reliability Badge */}
                    <span className={`text-[8px] font-mono font-black uppercase mt-1.5 px-1.5 py-0.5 rounded ${
                      !hasScheduled
                        ? "bg-white/5 text-slate-500 border border-white/10"
                        : rate >= 80
                        ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                        : rate >= 50
                        ? "bg-neutral-500/10 text-neutral-400 border border-neutral-500/20"
                        : rate > 0
                        ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                        : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                    }`}>
                      {!hasScheduled ? "REST DAY" : rate >= 80 ? "HIGH" : rate >= 50 ? "MED" : rate > 0 ? "LOW" : "0%"}
                    </span>

                    {/* Sample fraction count */}
                    <span className="text-[9px] font-mono text-slate-500 mt-1">
                      {item.totalCompleted}/{item.totalScheduled}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white/[0.03] border border-white/5 rounded-2xl p-3.5 mt-5 text-xs">
            <div className="flex items-start gap-2 text-slate-300">
              <Sparkles size={14} aria-hidden="true" className="text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-white">Discipline Insight:</span>{" "}
                {bestDay ? (
                  <>
                    You achieve peak discipline on <strong className="text-emerald-400">{bestDay.dayName}s ({bestDay.avgPercentage}%)</strong>. Consider placing high-effort habits on these high-energy days.
                  </>
                ) : (
                  "Complete habits across different days to unlock detailed discipline patterns."
                )}
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 4: CATEGORY FOCUS RELIABILITY */}
        <div className="bg-white/[0.02] border border-white/5 p-5 rounded-3xl backdrop-blur-xl flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <Layers size={16} aria-hidden="true" className="text-emerald-400" />
                Category Focus Reliability
              </h3>
              <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                {totalCategoryCheckIns} Check-Ins
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mb-5">
              Completion reliability rates and check-in distribution across lifestyle pillars.
            </p>

            {/* Visual SVG Donut + Category Breakdown List */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              {/* SVG Donut Chart (Check-In Share) */}
              <div className="flex flex-col items-center justify-center p-2 relative">
                <svg
                  role="img"
                  aria-label={`Category check-in distribution: ${totalCategoryCheckIns > 0 ? categoryData.filter(c => c.count > 0).map(c => `${c.name}: ${c.percentage}%`).join(", ") : "No check-ins yet"}`}
                  className="w-36 h-36 transform -rotate-90"
                  viewBox="0 0 100 100"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="transparent"
                    stroke="rgba(255,255,255,0.06)"
                    strokeWidth="12"
                  />

                  {totalCategoryCheckIns > 0 ? (
                    (() => {
                      let accumulatedPercent = 0;
                      const circumference = 2 * Math.PI * 38;

                      return categoryData
                        .filter((c) => c.count > 0)
                        .map((cat, idx) => {
                          const strokeLength = (cat.percentage / 100) * circumference;
                          const strokeOffset = (accumulatedPercent / 100) * circumference;
                          accumulatedPercent += cat.percentage;

                          return (
                            <circle
                              key={idx}
                              cx="50"
                              cy="50"
                              r="38"
                              fill="transparent"
                              stroke={cat.color}
                              strokeWidth="12"
                              strokeDasharray={`${strokeLength} ${circumference}`}
                              strokeDashoffset={-strokeOffset}
                              className="transition-all duration-500 cursor-pointer hover:opacity-80"
                              onMouseEnter={() => setHoveredCategory(cat.name)}
                              onMouseLeave={() => setHoveredCategory(null)}
                            />
                          );
                        });
                    })()
                  ) : (
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="transparent"
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth="12"
                      strokeDasharray="4 4"
                    />
                  )}
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-xl font-black text-white">
                    {totalCategoryCheckIns}
                  </span>
                  <span className="text-[9px] font-mono uppercase tracking-wider text-slate-400">
                    Check-Ins
                  </span>
                </div>
              </div>

              {/* Category Breakdown list */}
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1 scrollbar-hide">
                {categoryData.map((cat, idx) => {
                  const isHovered = hoveredCategory === cat.name;

                  return (
                    <div
                      key={idx}
                      onMouseEnter={() => setHoveredCategory(cat.name)}
                      onMouseLeave={() => setHoveredCategory(null)}
                      className={`p-2 rounded-xl border transition-all duration-200 cursor-pointer ${
                        isHovered
                          ? "bg-white/[0.06] border-white/20 shadow-md"
                          : "bg-white/[0.02] border-white/5 hover:bg-white/[0.04]"
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <span
                            className="w-2 h-2 rounded-full shrink-0 animate-pulse"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className="font-extrabold text-slate-200 truncate text-[11px]">{cat.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 font-mono text-[10px] shrink-0">
                          <span className="text-slate-500">Rel:</span>
                          <span className={`font-black px-1.5 py-0.2 rounded ${
                            cat.reliability === null
                              ? "bg-white/5 text-slate-500"
                              : cat.reliability >= 80 
                                ? "bg-emerald-500/15 text-emerald-400" 
                                : cat.reliability >= 50 
                                  ? "bg-cyan-500/15 text-cyan-400" 
                                  : "bg-amber-500/15 text-amber-400"
                          }`}>
                            {cat.reliability !== null ? `${cat.reliability}%` : cat.scheduled === 0 ? "NO HABITS" : "0%"}
                          </span>
                        </div>
                      </div>

                      {/* Mini progress bar showing reliability */}
                      <div className="w-full h-1 bg-white/[0.06] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${cat.reliability ?? 0}%`,
                            backgroundColor: cat.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-400 bg-white/[0.03] border border-white/5 rounded-2xl p-3.5 mt-5">
            Reliability index calculates completions divided by scheduled frequencies across available days. Donut chart shows total check-in share.
          </div>
        </div>
      </div>

      {/* SECTION 5: SPORTS & STUDIES SPECIFIC TRENDS UI */}
      {sportsAndStudiesMetrics.length > 0 && (
        <div className="bg-white/[0.02] border border-white/5 p-5 rounded-3xl backdrop-blur-xl space-y-4">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
              <Target size={16} aria-hidden="true" className="text-cyan-400" />
              Sports & Studies Discipline Overview
            </h3>
            <p className="text-[11px] text-slate-400">
              Direct, non-fabricated reliability mapping of your customized athletic training and academic programs.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {sportsAndStudiesMetrics.map((item) => (
              <div
                key={item.id}
                className="bg-[#0e0f14]/50 border border-white/5 rounded-2xl p-4 flex items-center justify-between hover:border-white/10 hover:bg-white/[0.01] transition-all"
              >
                <div className="min-w-0 flex-1 pr-3">
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                    <span className={`text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                      item.category === "Sports"
                        ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400"
                        : "bg-blue-500/10 border border-blue-500/20 text-blue-400"
                    }`}>
                      {item.category}
                    </span>
                    <span className="text-xs font-bold text-white truncate max-w-[140px] sm:max-w-none">
                      {item.name}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 font-mono">
                    {item.scheduledCount > 0
                      ? `Completed ${item.completedCount} of ${item.scheduledCount} scheduled sessions`
                      : "0 scheduled sessions"}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <div className={`text-xl font-black font-mono leading-none ${
                    item.reliability === null
                      ? "text-slate-600 text-xs"
                      : item.reliability >= 80
                      ? "text-emerald-400"
                      : item.reliability >= 50
                      ? "text-cyan-400"
                      : item.reliability > 0
                      ? "text-amber-400"
                      : "text-rose-400"
                  }`}>
                    {item.reliability !== null ? `${item.reliability}%` : item.scheduledCount === 0 ? "NO SESSIONS" : "0%"}
                  </div>
                  <span className="text-[8px] font-mono text-slate-500 uppercase font-black tracking-widest mt-1 block">
                    Reliability
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 5.5: HABIT-SPECIFIC STREAKS & 30-DAY VISUALIZATION */}
      <div className="bg-white/[0.02] border border-white/5 p-5 rounded-3xl backdrop-blur-xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
              <Flame size={16} aria-hidden="true" className="text-amber-400" />
              Habit Streaks & 30-Day History
            </h3>
            <p className="text-[11px] text-slate-400">
              Authoritative per-habit streaks with 30-day schedule-aware completion tracking.
            </p>
          </div>
          {userFrozen && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-950/40 border border-cyan-500/30 text-cyan-300 text-[10px] font-mono font-bold self-start sm:self-auto">
              <Snowflake size={12} className="text-cyan-300" />
              <span>STREAKS FROZEN & PROTECTED</span>
            </div>
          )}
        </div>

        {safeHabits.length === 0 ? (
          <div className="p-8 text-center bg-black/20 border border-white/5 rounded-2xl">
            <p className="text-xs font-mono text-slate-400">No habits found. Create a habit to begin tracking individual streaks.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {safeHabits.map((habit) => {
              const isFrozenHabit = Boolean(habit.isFrozen || userFrozen);
              const currentStreak = typeof habit.currentStreak === "number" ? habit.currentStreak : 0;
              const bestStreak = typeof habit.bestStreak === "number" ? habit.bestStreak : currentStreak;
              const IconComp = getHabitIconComponent(habit.icon, habit.name);
              const habitColor = getHabitColorTheme(habit.color || habit.category, habit.name);
              const resolvedCategory = resolveGlobalHabitCategory(habit) || habit.category || "General";

              // 30 days matrix ending today
              const habit30Days = dailyData.map((d, dayIdx) => {
                const dayDate = new Date(d.dateStr + "T12:00:00");
                const isToday = dayIdx === dailyData.length - 1;
                const isCompleted =
                  (Array.isArray(habit.completedDates) && habit.completedDates.includes(d.dateStr)) ||
                  (isToday && habit.completedToday);

                let isScheduled = false;
                try {
                  isScheduled = isHabitScheduledForDate(habit, dayDate);
                } catch {
                  isScheduled = false;
                }

                let status: "completed" | "freeze_protected" | "missed" | "rest_day" = "rest_day";
                if (isCompleted) {
                  status = "completed";
                } else if (isScheduled) {
                  if (isFrozenHabit && (isToday || d.dateStr >= analyticsStartDate)) {
                    status = "freeze_protected";
                  } else {
                    status = "missed";
                  }
                } else {
                  status = "rest_day";
                }

                return {
                  ...d,
                  status,
                  isScheduled,
                  isCompleted,
                };
              });

              // Formatted last completed date
              let lastCompletedDisplay = "Never";
              if (habit.lastCompletedDate) {
                const lDate = new Date(habit.lastCompletedDate + "T12:00:00");
                if (!isNaN(lDate.getTime())) {
                  const todayDateStr = getTodayDateString(new Date());
                  const yesterday = new Date();
                  yesterday.setDate(yesterday.getDate() - 1);
                  const yesterdayDateStr = getTodayDateString(yesterday);

                  if (habit.lastCompletedDate === todayDateStr) {
                    lastCompletedDisplay = "Today";
                  } else if (habit.lastCompletedDate === yesterdayDateStr) {
                    lastCompletedDisplay = "Yesterday";
                  } else {
                    lastCompletedDisplay = lDate.toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    });
                  }
                }
              }

              return (
                <div
                  key={habit.id}
                  className="bg-black/30 border border-white/5 rounded-2xl p-4 space-y-3.5 hover:border-white/10 transition-colors"
                >
                  {/* Header: Habit Details & Streaks */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {/* User-selected color applied ONLY to icon container */}
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                          isFrozenHabit
                            ? "bg-cyan-950/30 border-cyan-500/30 text-cyan-300"
                            : `${habitColor.bg} ${habitColor.border} ${habitColor.text}`
                        }`}
                      >
                        <IconComp size={16} aria-hidden="true" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-xs sm:text-sm font-bold text-white truncate max-w-[200px] sm:max-w-xs">
                            {habit.name}
                          </h4>
                          <span className="text-[9px] font-mono uppercase tracking-wider text-slate-400 bg-white/5 border border-white/5 px-1.5 py-0.5 rounded">
                            {resolvedCategory}
                          </span>
                          {habit.difficulty && (
                            <span className="text-[9px] font-mono text-zinc-400 bg-white/[0.03] border border-white/5 px-1.5 py-0.5 rounded">
                              {toDisplayDifficulty(habit.difficulty)} (+{getXpForDifficulty(habit.difficulty)} XP)
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                          Last completed: {lastCompletedDisplay}
                        </p>
                      </div>
                    </div>

                    {/* Streak Indicators */}
                    <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-center">
                      {/* Current Streak */}
                      <div
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border font-mono ${
                          isFrozenHabit
                            ? "bg-cyan-950/40 border-cyan-500/30 text-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.15)]"
                            : "bg-white/[0.04] border-white/10 text-white"
                        }`}
                        aria-label={
                          isFrozenHabit
                            ? `Current streak: ${currentStreak} days (Protected by streak freeze)`
                            : `Current streak: ${currentStreak} days`
                        }
                        title={
                          isFrozenHabit
                            ? `Protected by Streak Freeze: ${currentStreak} days`
                            : `Current streak: ${currentStreak} days`
                        }
                      >
                        <Flame
                          size={14}
                          className={`${
                            isFrozenHabit
                              ? "text-cyan-400 fill-cyan-400/20 drop-shadow-[0_0_6px_rgba(34,211,238,0.5)]"
                              : "text-amber-400 fill-amber-400/20"
                          } shrink-0`}
                          aria-hidden="true"
                        />
                        <div className="flex items-baseline gap-1">
                          <span className="text-xs font-black">{currentStreak}</span>
                          <span className="text-[9px] uppercase tracking-wider text-slate-400">
                            {isFrozenHabit ? "Frozen" : "Streak"}
                          </span>
                        </div>
                      </div>

                      {/* Best Streak */}
                      <div
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-white/10 bg-white/[0.02] text-zinc-300 font-mono"
                        aria-label={`Personal best streak: ${bestStreak} days`}
                        title={`Personal best streak: ${bestStreak} days`}
                      >
                        <Award size={14} className="text-amber-400 shrink-0" aria-hidden="true" />
                        <div className="flex items-baseline gap-1">
                          <span className="text-xs font-black text-white">{bestStreak}</span>
                          <span className="text-[9px] uppercase tracking-wider text-slate-400">Best</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 30-Day Completion Visualizer Grid */}
                  <div className="pt-2">
                    <div className="grid grid-cols-10 sm:grid-cols-15 md:grid-cols-30 gap-1">
                      {habit30Days.map((dayItem, dIdx) => {
                        let cellClasses = "";
                        let iconElement: React.ReactNode = null;
                        let statusLabel = "";

                        if (dayItem.status === "completed") {
                          cellClasses = "bg-white text-black font-extrabold border-white shadow-sm hover:scale-110";
                          iconElement = <Check size={10} className="stroke-[3]" aria-hidden="true" />;
                          statusLabel = "Completed";
                        } else if (dayItem.status === "freeze_protected") {
                          cellClasses =
                            "bg-cyan-950/60 border border-cyan-500/50 text-cyan-300 hover:scale-110 shadow-[0_0_8px_rgba(6,182,212,0.2)]";
                          iconElement = <Snowflake size={10} className="text-cyan-400" aria-hidden="true" />;
                          statusLabel = "Streak Protected by Freeze";
                        } else if (dayItem.status === "missed") {
                          cellClasses = "bg-rose-950/20 border border-rose-500/30 text-rose-400 hover:scale-110";
                          iconElement = <span className="text-[8px] font-black leading-none">✕</span>;
                          statusLabel = "Missed Scheduled Day";
                        } else {
                          // Rest day
                          cellClasses = "bg-white/[0.02] border border-white/5 text-zinc-600 hover:border-white/20";
                          iconElement = <Minus size={10} aria-hidden="true" />;
                          statusLabel = "Rest Day (Unscheduled)";
                        }

                        return (
                          <div
                            key={dIdx}
                            role="img"
                            aria-label={`${habit.name} on ${dayItem.fullDayName}, ${dayItem.displayDate}: ${statusLabel}`}
                            title={`${dayItem.fullDayName}, ${dayItem.displayDate}: ${statusLabel}`}
                            className={`h-7 rounded-lg flex items-center justify-center transition-all duration-150 cursor-pointer ${cellClasses}`}
                          >
                            {iconElement}
                          </div>
                        );
                      })}
                    </div>

                    {/* Date endpoints */}
                    <div className="flex justify-between text-[9px] font-mono text-slate-500 mt-1.5 px-0.5">
                      <span>{habit30Days[0]?.displayDate}</span>
                      <span>{habit30Days[Math.floor(habit30Days.length / 2)]?.displayDate}</span>
                      <span>{habit30Days[habit30Days.length - 1]?.displayDate} (Today)</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Legend for 30-Day Completion Visualizer */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-[10px] text-slate-400 pt-3 border-t border-white/5 font-mono">
          <span className="text-slate-500">Legend:</span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-white text-black flex items-center justify-center text-[8px] font-bold">✓</span> Completed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-rose-950/40 border border-rose-500/40 text-rose-400 flex items-center justify-center text-[8px] font-bold">✕</span> Missed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-white/[0.02] border border-white/5 text-zinc-600 flex items-center justify-center text-[8px] font-bold">-</span> Rest Day
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-cyan-950/60 border border-cyan-500/50 text-cyan-300 flex items-center justify-center text-[8px] font-bold">❄</span> Freeze Protected
            </span>
          </div>
        </div>
      </div>

      {/* SECTION 6: 30-DAY DAILY CONSISTENCY HEATMAP */}
      <div className="bg-white/[0.02] border border-white/5 p-5 rounded-3xl backdrop-blur-xl">
        <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2 mb-3">
          <CheckCircle2 size={16} aria-hidden="true" className="text-cyan-400" />
          30-Day Check-In Heatmap (29 Days Ago → Today)
        </h3>

        <div className="grid grid-cols-5 sm:grid-cols-10 md:grid-cols-15 lg:grid-cols-30 gap-1.5 pt-2">
          {dailyData.map((d, idx) => {
            // 1. Unavailable date (Before analytics start date)
            if (!d.hasData) {
              return (
                <div
                  key={idx}
                  role="img"
                  aria-label={`${d.fullDayName}, ${d.displayDate}: No data yet (before account or habit start)`}
                  title={`${d.fullDayName}, ${d.displayDate}: NO DATA YET (Before account/habit start)`}
                  className="h-10 rounded-xl border border-dashed border-white/10 bg-[#0c0d12] flex flex-col items-center justify-center p-1 transition-all duration-200 hover:scale-110 cursor-pointer"
                >
                  <span className="text-[8px] font-bold text-slate-600 uppercase">
                    {d.dayName ? d.dayName.charAt(0) : ""}
                  </span>
                  <span className="text-[8px] font-mono text-slate-600">—</span>
                </div>
              );
            }

            // 2. Available date with 0 scheduled habits
            if (d.totalScheduled === 0) {
              return (
                <div
                  key={idx}
                  role="img"
                  aria-label={`${d.fullDayName}, ${d.displayDate}: No habits scheduled`}
                  title={`${d.fullDayName}, ${d.displayDate}: No habits scheduled`}
                  className="h-10 rounded-xl border border-white/5 bg-white/[0.03] flex flex-col items-center justify-center p-1 transition-all duration-200 hover:scale-110 cursor-pointer"
                >
                  <span className="text-[8px] font-bold text-slate-500 uppercase">
                    {d.dayName ? d.dayName.charAt(0) : ""}
                  </span>
                  <span className="text-[8px] font-mono text-slate-500">—</span>
                </div>
              );
            }

            // 3. Available date with scheduled habits
            const rate = d.completionRate ?? 0;
            const bgClass =
              rate >= 80
                ? "bg-emerald-500/80 border-emerald-400/50 text-white shadow-[0_0_8px_rgba(16,185,129,0.3)]"
                : rate >= 50
                ? "bg-cyan-500/60 border-cyan-400/40 text-cyan-100"
                : rate > 0
                ? "bg-amber-500/40 border-amber-400/30 text-amber-200"
                : "bg-rose-950/50 border-rose-500/50 text-rose-300 shadow-[0_0_8px_rgba(244,63,94,0.3)]";

            return (
              <div
                key={idx}
                role="img"
                aria-label={`${d.fullDayName}, ${d.displayDate}: ${rate}% (${d.completedCount} of ${d.totalScheduled} habits completed)`}
                title={`${d.fullDayName}, ${d.displayDate}: ${rate}% (${d.completedCount}/${d.totalScheduled} habits completed)`}
                className={`h-10 rounded-xl border flex flex-col items-center justify-center p-1 transition-all duration-200 hover:scale-110 cursor-pointer ${bgClass}`}
              >
                <span className="text-[8px] font-bold text-white/70 uppercase">
                  {d.dayName ? d.dayName.charAt(0) : ""}
                </span>
                <span className="text-[9px] font-black text-white">{rate}%</span>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-[10px] text-slate-400 mt-4 pt-3 border-t border-white/5 font-mono">
          <span>29 days ago</span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-[#0c0d12] border border-dashed border-white/10" /> NO DATA
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-white/[0.03] border border-white/5" /> No Habits
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-rose-950/50 border border-rose-500/50" /> 0% (Real Zero)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-amber-500/40" /> 1-49%
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-cyan-500/60" /> 50-79%
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-emerald-500/80" /> 80%+
            </span>
          </div>
          <span>Today</span>
        </div>
      </div>
    </div>
  );
}
