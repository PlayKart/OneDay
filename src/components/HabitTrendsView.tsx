import React, { useState, useMemo, useEffect } from "react";
import { useStore } from "../store/useStore";
import { colors } from "./ui/tokens";
import { Habit } from "../types";
import { getTodayDateString, isHabitScheduledForDate } from "../lib/habitUtils";
import { getHabitColorTheme, getHabitIconComponent, resolveHabitCategory as resolveGlobalHabitCategory } from "../lib/habitIcons";
import { isUserFrozen } from "../utils/freezeUtils";
import { toDisplayDifficulty, getXpForDifficulty } from "../utils";
import {
  TrendUp,
  Medal,
  CalendarBlank,
  CheckCircle,
  Star,
  ChartBar,
  Fire,
  Target,
  ArrowUpRight,
  ArrowDownRight,
  Pulse,
  Stack,
  CircleNotch,
  Warning,
  Info,
  Clock,
  ShieldWarning,
  Snowflake,
  Check,
  Minus,
  Lock,
} from "@phosphor-icons/react";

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
        badgeBg: "bg-hover border-line",
        badgeText: "text-text",
      };
    }
    if (availableDaysCount < 7) {
      return {
        level: "1-6",
        title: "EARLY INSIGHTS",
        label: `${availableDaysCount} ${availableDaysCount === 1 ? "DAY" : "DAYS"} OF DATA`,
        badgeBg: "bg-accent border-accent",
        badgeText: "text-accent",
      };
    }
    if (availableDaysCount < 14) {
      return {
        level: "7-13",
        title: "7-DAY INSIGHTS",
        label: `${availableDaysCount} DAYS OF DATA`,
        badgeBg: "bg-surface border-line",
        badgeText: "text-secondary",
      };
    }
    if (availableDaysCount < 30) {
      return {
        level: "14-29",
        title: "14-DAY INSIGHTS",
        label: `${availableDaysCount} DAYS OF DATA`,
        badgeBg: "bg-hover border-line",
        badgeText: "text-text",
      };
    }
    return {
      level: "30+",
      title: "FULL 30-DAY INSIGHTS",
      label: "30 DAYS OF DATA",
      badgeBg: "bg-surface border-line",
      badgeText: "text-secondary",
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
    "Sports": colors.accent,
    "Studies": colors.text,
    "Health & Fitness": colors.text,
    "Mind & Focus": colors.text,
    "Productivity": colors.secondary,
    "Lifestyle": colors.accent,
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
        color: CATEGORY_COLORS[name] || colors.secondary,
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
        <div className="p-5 bg-error/15 border border-error rounded-3xl text-center space-y-4 max-w-lg mx-auto backdrop-blur-xl">
          <div className="w-12 h-12 bg-error/15 border border-error rounded-2xl flex items-center justify-center text-error mx-auto">
            <Warning size={24} />
          </div>
          <div className="space-y-1">
            <h4 className="text-text font-heavy   text-xs">Analytics Sync Failed</h4>
            <p className="text-error text-xs leading-relaxed">
              {error}
            </p>
          </div>
          <button
            type="button"
            onClick={loadAnalytics}
            disabled={isRefreshing}
            className="px-4 py-2 bg-error/15 hover:bg-error/15 border border-error hover:border-error rounded-xl text-xs font-bold text-error transition-all cursor-pointer inline-flex items-center gap-2 focus:outline-none"
          >
            {isRefreshing ? <CircleNotch size={12} className="animate-spin" /> : null}
            <span>Retry Connection</span>
          </button>
        </div>
      )}

      {/* HEADER ROW, MATURITY BADGE & TIMEFRAME SELECTOR */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-text/[0.02] border border-line p-5 rounded-3xl backdrop-blur-xl">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-8 h-8 rounded-xl bg-surface border border-line flex items-center justify-center text-secondary">
              <ChartBar size={18} aria-hidden="true" />
            </div>
            <h2 className="text-xl font-heavy text-text ">30-Day Discipline Trends</h2>
            <span className={`text-[10px] font-mono font-heavy  px-2.5 py-1 rounded-lg border ${maturityState.badgeBg} ${maturityState.badgeText}`}>
              {maturityState.title} ({maturityState.label})
            </span>
          </div>
          <p className="text-text text-xs mt-1.5">
            Analyze your consistency patterns, peak discipline days, and completion velocity based on actual available data.
          </p>
        </div>

        {/* Timeframe Selector */}
        <div role="tablist" aria-label="Discipline trends timeframe" className="flex items-center bg-bg border border-line p-1 rounded-2xl">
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
                  ? "bg-text text-bg "
                  : "text-text hover:text-text"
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
        <div className="bg-text/[0.03] border border-line p-4 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-heavy  text-secondary ">
              Avg Discipline
            </span>
            <div className="w-7 h-7 rounded-lg bg-surface border border-line flex items-center justify-center text-secondary">
              <Target size={14} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-heavy text-text">
              {stats.overallRate !== null ? `${stats.overallRate}%` : "NO DATA"}
            </div>
            <div className="flex items-center gap-1 text-[10px] font-bold mt-1">
              {stats.canCompareVelocity && stats.rateDiff !== null ? (
                stats.rateDiff >= 0 ? (
                  <span className="text-secondary flex items-center gap-0.5">
                    <ArrowUpRight size={12} /> +{stats.rateDiff}% vs prev period
                  </span>
                ) : (
                  <span className="text-error flex items-center gap-0.5">
                    <ArrowDownRight size={12} /> {stats.rateDiff}% vs prev period
                  </span>
                )
              ) : (
                <span className="text-secondary flex items-center gap-0.5 font-mono">
                  <Info size={11} /> N/A (Requires 14+ days)
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Card 2: Total Check-Ins */}
        <div className="bg-text/[0.03] border border-line p-4 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-heavy  text-secondary ">
              Total Check-Ins
            </span>
            <div className="w-7 h-7 rounded-lg bg-surface border border-line flex items-center justify-center text-secondary">
              <CheckCircle size={14} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-heavy text-text">{stats.totalCompleted}</div>
            <div className="text-[10px] font-medium text-text mt-1">
              Out of {stats.totalScheduled} scheduled ({stats.validDaysCount} days)
            </div>
          </div>
        </div>

        {/* Card 3: Best Day of Week */}
        <div className="bg-text/[0.03] border border-line p-4 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-heavy  text-secondary ">
              Peak Discipline
            </span>
            <div className="w-7 h-7 rounded-lg bg-hover border border-line flex items-center justify-center text-text">
              <Medal size={14} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-xl font-heavy text-text">
              {bestDay ? bestDay.dayName : "NOT ENOUGH DATA"}
            </div>
            <div className="text-[10px] font-bold text-text mt-1">
              {bestDay
                ? `${bestDay.avgPercentage}% rate (${bestDay.totalCompleted}/${bestDay.totalScheduled})`
                : "Requires 2+ scheduled sessions"}
            </div>
          </div>
        </div>

        {/* Card 4: Active Streak */}
        <div className="bg-text/[0.03] border border-line p-4 rounded-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-heavy  text-secondary ">
              Active Streak
            </span>
            <div className="w-7 h-7 rounded-lg bg-accent border border-accent flex items-center justify-center text-accent">
              <Fire size={14} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-heavy text-text">
              {user?.currentStreak ?? user?.streak ?? 0} <span className="text-xs font-bold text-secondary">Days</span>
            </div>
            <div className="text-[10px] font-medium text-text mt-1">
              Keep momentum strong
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: COMPLETION VELOCITY TIMELINE */}
      <div className="bg-text/[0.02] border border-line p-5 rounded-3xl backdrop-blur-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-6">
          <div>
            <h3 className="text-sm font-heavy   text-text flex items-center gap-2">
              <Pulse size={16} aria-hidden="true" className="text-secondary" />
              Completion Velocity ({timeframe} Days)
            </h3>
            <p className="text-[11px] text-text">
              Daily habit completion percentage with 80% discipline benchmark. Unavailable dates render as NO DATA.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-bold text-text">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-surface" />
              Completion Rate %
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-surface" />
              80% Benchmark
            </span>
          </div>
        </div>

        {/* Velocity Chart Bars */}
        <div className="w-full">
          {filteredDailyData.length > 0 ? (
            <div className="space-y-3">
              <div className="relative h-44 w-full bg-bg border border-line rounded-2xl p-3 flex items-end justify-between gap-1 sm:gap-2">
                {/* 80% Benchmark line */}
                <div
                  className="absolute left-0 right-0 border-b border-line border-dashed pointer-events-none z-10"
                  style={{ bottom: "80%" }}
                >
                  <span className="absolute right-2 -top-4 text-[9px] font-mono font-bold text-secondary bg-surface/90 px-1.5 py-0.5 rounded border border-line">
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
                          <div className="absolute -top-16 z-30 bg-surface border border-line text-text rounded-xl p-2  text-[10px] whitespace-nowrap pointer-events-none">
                            <div className="font-bold text-text">{d.fullDayName}, {d.displayDate}</div>
                            <div className="text-secondary italic">NO DATA YET (Before account/habit start)</div>
                          </div>
                        )}
                        <div className="w-full max-w-[20px] h-[6%] rounded-t-md bg-text/[0.02] border border-dashed border-line" />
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
                          <div className="absolute -top-16 z-30 bg-surface border border-line text-text rounded-xl p-2  text-[10px] whitespace-nowrap pointer-events-none">
                            <div className="font-bold text-text">{d.fullDayName}, {d.displayDate}</div>
                            <div className="text-text">0 habits scheduled on this day</div>
                          </div>
                        )}
                        <div className="w-full max-w-[20px] h-[6%] rounded-t-md bg-surface border border-line" />
                      </div>
                    );
                  }

                  // 3. Available date with scheduled habits
                  const rate = d.completionRate ?? 0;
                  const barHeight = Math.max(rate, 6);
                  const barColor =
                    rate >= 80
                      ? "   border-line"
                      : rate >= 50
                      ? "   border-line"
                      : rate > 0
                      ? "   border-accent"
                      : "   border-error ";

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
                        <div className="absolute -top-16 z-30 bg-surface border border-line text-text rounded-xl p-2  text-[10px] whitespace-nowrap pointer-events-none">
                          <div className="font-bold text-secondary">{d.fullDayName}, {d.displayDate}</div>
                          <div className="text-text">
                            {d.completedCount} / {d.totalScheduled} Completed ({rate}%)
                          </div>
                        </div>
                      )}

                      <div
                        style={{ height: `${barHeight}%` }}
                        className={`w-full max-w-[20px] rounded-t-md transition-all duration-300 border-t ${barColor} ${
                          isHovered ? "ring-2 ring-line scale-105 " : ""
                        }`}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Date ticks */}
              <div className="flex justify-between text-[10px] font-mono text-secondary px-2">
                <span>{filteredDailyData[0]?.displayDate}</span>
                <span>{filteredDailyData[Math.floor(filteredDailyData.length / 2)]?.displayDate}</span>
                <span>{filteredDailyData[filteredDailyData.length - 1]?.displayDate} (Today)</span>
              </div>
            </div>
          ) : (
            <div className="h-44 flex items-center justify-center text-xs text-secondary font-mono">
              No completion data recorded for this period.
            </div>
          )}
        </div>
      </div>

      {/* GRID: DAY-OF-WEEK PATTERN & CATEGORY BREAKDOWN */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* SECTION 3: DAY-OF-WEEK PATTERN */}
        <div className="bg-text/[0.02] border border-line p-5 rounded-3xl backdrop-blur-xl flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-heavy   text-text flex items-center gap-2">
                <CalendarBlank size={16} aria-hidden="true" className="text-text" />
                Day-of-Week Pattern Reliability
              </h3>
              <span className="text-[10px] font-mono font-bold text-text bg-hover border border-line px-2 py-0.5 rounded-full">
                {maturityState.label}
              </span>
            </div>
            <p className="text-[11px] text-text mb-5">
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
                  ? "   border border-line "
                  : isMid
                  ? "   border border-line"
                  : isLow
                  ? "   border border-accent"
                  : isZero
                  ? "   border border-error"
                  : "bg-surface border border-line";

                return (
                  <div
                    key={idx}
                    role="img"
                    aria-label={`${item.dayName}: ${hasScheduled ? `${rate}% average completion (${item.totalCompleted} of ${item.totalScheduled})` : "No data available"}`}
                    className="flex flex-col items-center group/dow transition-all duration-200"
                  >
                    {/* Percentage text */}
                    <span className="text-[10px] font-mono font-heavy text-text mb-1.5">
                      {hasScheduled ? `${rate}%` : "—"}
                    </span>

                    {/* Bar Container Track */}
                    <div className="w-full h-28 bg-text/[0.02] border border-line/[0.06] rounded-xl flex flex-col justify-end p-1 relative overflow-hidden group-hover/dow:border-line transition-all">
                      <div
                        style={{ height: `${barHeight}%` }}
                        className={`w-full rounded-lg transition-all duration-500 ${barFill} group-hover/dow:brightness-125`}
                      />
                    </div>

                    {/* Day label */}
                    <span className="text-[11px] font-heavy text-text   mt-2 group-hover/dow:text-text">
                      {item.dayName}
                    </span>

                    {/* Reliability Badge */}
                    <span className={`text-[8px] font-mono font-heavy  mt-1.5 px-1.5 py-0.5 rounded ${
                      !hasScheduled
                        ? "bg-surface text-secondary border border-line"
                        : rate >= 80
                        ? "bg-surface text-secondary border border-line"
                        : rate >= 50
                        ? "bg-hover text-text border border-line"
                        : rate > 0
                        ? "bg-accent text-accent border border-accent"
                        : "bg-error/15 text-error border border-error"
                    }`}>
                      {!hasScheduled ? "REST DAY" : rate >= 80 ? "HIGH" : rate >= 50 ? "MED" : rate > 0 ? "LOW" : "0%"}
                    </span>

                    {/* Sample fraction count */}
                    <span className="text-[9px] font-mono text-secondary mt-1">
                      {item.totalCompleted}/{item.totalScheduled}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-text/[0.03] border border-line rounded-2xl p-3.5 mt-5 text-xs">
            <div className="flex items-start gap-2 text-text">
              <Star size={14} aria-hidden="true" className="text-accent shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-text">Discipline Insight:</span>{" "}
                {bestDay ? (
                  <>
                    You achieve peak discipline on <strong className="text-secondary">{bestDay.dayName}s ({bestDay.avgPercentage}%)</strong>. Consider placing high-effort habits on these high-energy days.
                  </>
                ) : (
                  "Complete habits across different days to unlock detailed discipline patterns."
                )}
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 4: CATEGORY FOCUS RELIABILITY */}
        <div className="bg-text/[0.02] border border-line p-5 rounded-3xl backdrop-blur-xl flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-heavy   text-text flex items-center gap-2">
                <Stack size={16} aria-hidden="true" className="text-secondary" />
                Category Focus Reliability
              </h3>
              <span className="text-[10px] font-mono font-bold text-secondary bg-surface border border-line px-2 py-0.5 rounded-full">
                {totalCategoryCheckIns} Check-Ins
              </span>
            </div>
            <p className="text-[11px] text-text mb-5">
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
                    stroke={colors.line}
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
                      stroke={colors.line}
                      strokeWidth="12"
                      strokeDasharray="4 4"
                    />
                  )}
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-xl font-heavy text-text">
                    {totalCategoryCheckIns}
                  </span>
                  <span className="text-[9px] font-mono   text-text">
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
                          ? "bg-text/[0.06] border-line "
                          : "bg-text/[0.02] border-line hover:bg-text/[0.04]"
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <span
                            className="w-2 h-2 rounded-full shrink-0 animate-pulse"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className="font-heavy text-text truncate text-[11px]">{cat.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 font-mono text-[10px] shrink-0">
                          <span className="text-secondary">Rel:</span>
                          <span className={`font-heavy px-1.5 py-0.2 rounded ${
                            cat.reliability === null
                              ? "bg-surface text-secondary"
                              : cat.reliability >= 80 
                                ? "bg-surface text-secondary" 
                                : cat.reliability >= 50 
                                  ? "bg-surface text-secondary" 
                                  : "bg-accent text-accent"
                          }`}>
                            {cat.reliability !== null ? `${cat.reliability}%` : cat.scheduled === 0 ? "NO HABITS" : "0%"}
                          </span>
                        </div>
                      </div>

                      {/* Mini progress bar showing reliability */}
                      <div className="w-full h-1 bg-text/[0.06] rounded-full overflow-hidden">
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

          <div className="text-[11px] text-text bg-text/[0.03] border border-line rounded-2xl p-3.5 mt-5">
            Reliability index calculates completions divided by scheduled frequencies across available days. Donut chart shows total check-in share.
          </div>
        </div>
      </div>

      {/* SECTION 5: SPORTS & STUDIES SPECIFIC TRENDS UI */}
      {sportsAndStudiesMetrics.length > 0 && (
        <div className="bg-text/[0.02] border border-line p-5 rounded-3xl backdrop-blur-xl space-y-4">
          <div>
            <h3 className="text-sm font-heavy   text-text flex items-center gap-2">
              <Target size={16} aria-hidden="true" className="text-secondary" />
              Sports & Studies Discipline Overview
            </h3>
            <p className="text-[11px] text-text">
              Direct, non-fabricated reliability mapping of your customized athletic training and academic programs.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {sportsAndStudiesMetrics.map((item) => (
              <div
                key={item.id}
                className="bg-surface/50 border border-line rounded-2xl p-4 flex items-center justify-between hover:border-line hover:bg-text/[0.01] transition-all"
              >
                <div className="min-w-0 flex-1 pr-3">
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                    <span className={`text-[9px] font-mono font-bold   px-2 py-0.5 rounded ${
                      item.category === "Sports"
                        ? "bg-surface border border-line text-secondary"
                        : "bg-surface border border-line text-secondary"
                    }`}>
                      {item.category}
                    </span>
                    <span className="text-xs font-bold text-text truncate max-w-[140px] sm:max-w-none">
                      {item.name}
                    </span>
                  </div>
                  <p className="text-[10px] text-text font-mono">
                    {item.scheduledCount > 0
                      ? `Completed ${item.completedCount} of ${item.scheduledCount} scheduled sessions`
                      : "0 scheduled sessions"}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <div className={`text-xl font-heavy font-mono leading-none ${
                    item.reliability === null
                      ? "text-secondary text-xs"
                      : item.reliability >= 80
                      ? "text-secondary"
                      : item.reliability >= 50
                      ? "text-secondary"
                      : item.reliability > 0
                      ? "text-accent"
                      : "text-error"
                  }`}>
                    {item.reliability !== null ? `${item.reliability}%` : item.scheduledCount === 0 ? "NO SESSIONS" : "0%"}
                  </div>
                  <span className="text-[8px] font-mono text-secondary  font-heavy  mt-1 block">
                    Reliability
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 5.5: HABIT-SPECIFIC STREAKS & 30-DAY VISUALIZATION */}
      <div className="bg-text/[0.02] border border-line p-5 rounded-3xl backdrop-blur-xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-heavy   text-text flex items-center gap-2">
              <Fire size={16} aria-hidden="true" className="text-accent" />
              Habit Streaks & 30-Day History
            </h3>
            <p className="text-[11px] text-text">
              Authoritative per-habit streaks with 30-day schedule-aware completion tracking.
            </p>
          </div>
          {userFrozen && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface border border-line text-secondary text-[10px] font-mono font-bold self-start sm:self-auto">
              <Snowflake size={12} className="text-secondary" />
              <span>STREAKS FROZEN & PROTECTED</span>
            </div>
          )}
        </div>

        {safeHabits.length === 0 ? (
          <div className="p-8 text-center bg-bg border border-line rounded-2xl">
            <p className="text-xs font-mono text-text">No habits found. Create a habit to begin tracking individual streaks.</p>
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
                  className="bg-bg border border-line rounded-2xl p-4 space-y-3.5 hover:border-line transition-colors"
                >
                  {/* Header: Habit Details & Streaks */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {/* User-selected color applied ONLY to icon container */}
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                          isFrozenHabit
                            ? "bg-surface border-line text-secondary"
                            : `${habitColor.bg} ${habitColor.border} ${habitColor.text}`
                        }`}
                      >
                        <IconComp size={16} aria-hidden="true" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-xs sm:text-sm font-bold text-text truncate max-w-[200px] sm:max-w-xs">
                            {habit.name}
                          </h4>
                          <span className="text-[9px] font-mono   text-text bg-surface border border-line px-1.5 py-0.5 rounded">
                            {resolvedCategory}
                          </span>
                          {habit.difficulty && (
                            <span className="text-[9px] font-mono text-text bg-text/[0.03] border border-line px-1.5 py-0.5 rounded">
                              {toDisplayDifficulty(habit.difficulty)} (+{getXpForDifficulty(habit.difficulty)} XP)
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-secondary font-mono mt-0.5">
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
                            ? "bg-surface border-line text-secondary "
                            : "bg-text/[0.04] border-line text-text"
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
                        <Fire
                          size={14}
                          className={`${
                            isFrozenHabit
                              ? "text-secondary fill-current drop-"
                              : "text-accent fill-accent"
                          } shrink-0`}
                          aria-hidden="true"
                        />
                        <div className="flex items-baseline gap-1">
                          <span className="text-xs font-heavy">{currentStreak}</span>
                          <span className="text-[9px]   text-text">
                            {isFrozenHabit ? "Frozen" : "Streak"}
                          </span>
                        </div>
                      </div>

                      {/* Best Streak */}
                      <div
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-line bg-text/[0.02] text-text font-mono"
                        aria-label={`Personal best streak: ${bestStreak} days`}
                        title={`Personal best streak: ${bestStreak} days`}
                      >
                        <Medal size={14} className="text-accent shrink-0" aria-hidden="true" />
                        <div className="flex items-baseline gap-1">
                          <span className="text-xs font-heavy text-text">{bestStreak}</span>
                          <span className="text-[9px]   text-text">Best</span>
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
                          cellClasses = "bg-text text-bg font-heavy border-line  ";
                          iconElement = <Check size={10} className="stroke-[3]" aria-hidden="true" />;
                          statusLabel = "Completed";
                        } else if (dayItem.status === "freeze_protected") {
                          cellClasses =
                            "bg-surface border border-line text-secondary  ";
                          iconElement = <Snowflake size={10} className="text-secondary" aria-hidden="true" />;
                          statusLabel = "Streak Protected by Freeze";
                        } else if (dayItem.status === "missed") {
                          cellClasses = "bg-error/15 border border-error text-error ";
                          iconElement = <span className="text-[8px] font-heavy leading-none"></span>;
                          statusLabel = "Missed Scheduled Day";
                        } else {
                          // Rest day
                          cellClasses = "bg-text/[0.02] border border-line text-secondary hover:border-line";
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
                    <div className="flex justify-between text-[9px] font-mono text-secondary mt-1.5 px-0.5">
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
        <div className="flex flex-wrap items-center justify-between gap-3 text-[10px] text-text pt-3 border-t border-line font-mono">
          <span className="text-secondary">Legend:</span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-text text-bg flex items-center justify-center text-[8px] font-bold"></span> Completed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-error/15 border border-error text-error flex items-center justify-center text-[8px] font-bold"></span> Missed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-text/[0.02] border border-line text-secondary flex items-center justify-center text-[8px] font-bold">-</span> Rest Day
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-surface border border-line text-secondary flex items-center justify-center text-[8px] font-bold"><Snowflake size={10} weight="bold" aria-hidden="true" /></span> Freeze Protected
            </span>
          </div>
        </div>
      </div>

      {/* SECTION 6: 30-DAY DAILY CONSISTENCY HEATMAP */}
      <div className="bg-text/[0.02] border border-line p-5 rounded-3xl backdrop-blur-xl">
        <h3 className="text-sm font-heavy   text-text flex items-center gap-2 mb-3">
          <CheckCircle size={16} aria-hidden="true" className="text-secondary" />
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
                  className="h-10 rounded-xl border border-dashed border-line bg-surface flex flex-col items-center justify-center p-1 transition-all duration-200  cursor-pointer"
                >
                  <span className="text-[8px] font-bold text-secondary ">
                    {d.dayName ? d.dayName.charAt(0) : ""}
                  </span>
                  <span className="text-[8px] font-mono text-secondary">—</span>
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
                  className="h-10 rounded-xl border border-line bg-text/[0.03] flex flex-col items-center justify-center p-1 transition-all duration-200  cursor-pointer"
                >
                  <span className="text-[8px] font-bold text-secondary ">
                    {d.dayName ? d.dayName.charAt(0) : ""}
                  </span>
                  <span className="text-[8px] font-mono text-secondary">—</span>
                </div>
              );
            }

            // 3. Available date with scheduled habits
            const rate = d.completionRate ?? 0;
            const bgClass =
              rate >= 80
                ? "bg-surface border-line text-text "
                : rate >= 50
                ? "bg-surface border-line text-secondary"
                : rate > 0
                ? "bg-accent border-accent text-accent"
                : "bg-error/15 border-error text-error ";

            return (
              <div
                key={idx}
                role="img"
                aria-label={`${d.fullDayName}, ${d.displayDate}: ${rate}% (${d.completedCount} of ${d.totalScheduled} habits completed)`}
                title={`${d.fullDayName}, ${d.displayDate}: ${rate}% (${d.completedCount}/${d.totalScheduled} habits completed)`}
                className={`h-10 rounded-xl border flex flex-col items-center justify-center p-1 transition-all duration-200  cursor-pointer ${bgClass}`}
              >
                <span className="text-[8px] font-bold text-text ">
                  {d.dayName ? d.dayName.charAt(0) : ""}
                </span>
                <span className="text-[9px] font-heavy text-text">{rate}%</span>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-[10px] text-text mt-4 pt-3 border-t border-line font-mono">
          <span>29 days ago</span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-surface border border-dashed border-line" /> NO DATA
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-text/[0.03] border border-line" /> No Habits
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-error/15 border border-error" /> 0% (Real Zero)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-accent" /> 1-49%
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-surface" /> 50-79%
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-surface" /> 80%+
            </span>
          </div>
          <span>Today</span>
        </div>
      </div>
    </div>
  );
}
