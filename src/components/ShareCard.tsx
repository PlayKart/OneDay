import React from "react";
import { Flame } from "lucide-react";
import { MonolithLogo } from "./MonolithLogo";
import { getHabitColorTheme, getHabitIconComponent } from "../lib/habitIcons";
import {
  SHARE_CTA,
  SHARE_DOMAIN_LABEL,
  buildLast7Days,
  getFirstName,
  getMilestoneCopy,
  getShareFormatSpec,
  getStreakFontSize,
  shouldShowDotGrid,
} from "../utils/shareCard";
import type { ShareFormatId, ShareTemplateId } from "../utils/shareCard";
import { SHARE_QR_PATH, SHARE_QR_SIZE } from "../utils/shareQr";

export type { ShareFormatId, ShareTemplateId } from "../utils/shareCard";

export interface ShareCardProps {
  template?: ShareTemplateId;
  format?: ShareFormatId;
  /** Authoritative streak from the backend. Never recalculated on the card. */
  authoritativeStreak: number;
  userName?: string;
  userEmail?: string;
  habitName?: string;
  habitIcon?: string;
  habitColor?: string;
  completedDates?: string[];
  completedToday?: boolean;
  className?: string;
  cardRef?: React.RefObject<HTMLDivElement | null>;
}

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1350;

interface ShareCardTheme {
  background: string;
  accent: string;
  surface: string;
  surfaceBorder: string;
  muted: string;
  frame: string;
  glow: string | null;
}

const THEMES: Record<ShareTemplateId, ShareCardTheme> = {
  signature: {
    background: "#050505",
    accent: "#F7B733",
    surface: "rgba(255,255,255,0.06)",
    surfaceBorder: "rgba(255,255,255,0.12)",
    muted: "rgba(255,255,255,0.66)",
    frame: "rgba(255,255,255,0.10)",
    glow: "radial-gradient(closest-side, rgba(247,183,51,0.20), rgba(247,183,51,0) 70%)",
  },
  monochrome: {
    background: "#000000",
    accent: "#FFFFFF",
    surface: "rgba(255,255,255,0.07)",
    surfaceBorder: "rgba(255,255,255,0.22)",
    muted: "rgba(255,255,255,0.62)",
    frame: "rgba(255,255,255,0.22)",
    glow: null,
  },
  editorial: {
    background: "#0A0A0A",
    accent: "#F7B733",
    surface: "rgba(255,255,255,0.05)",
    surfaceBorder: "rgba(247,183,51,0.28)",
    muted: "rgba(255,255,255,0.62)",
    frame: "rgba(247,183,51,0.32)",
    glow: "radial-gradient(closest-side, rgba(247,183,51,0.14), rgba(247,183,51,0) 72%)",
  },
};

function QrCode({ size }: { size: number }) {
  return (
    <div
      className="shrink-0 bg-white"
      style={{
        width: size,
        height: size,
        padding: Math.round(size * 0.09),
        borderRadius: Math.round(size * 0.1),
      }}
      data-testid="share-qr"
    >
      <svg
        viewBox={`0 0 ${SHARE_QR_SIZE} ${SHARE_QR_SIZE}`}
        width="100%"
        height="100%"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <path d={SHARE_QR_PATH} fill="#000000" />
      </svg>
    </div>
  );
}

export function ShareCard({
  template = "signature",
  format = "post",
  authoritativeStreak,
  userName,
  userEmail,
  habitName = "",
  habitIcon,
  habitColor,
  completedDates,
  completedToday,
  className = "",
  cardRef,
}: ShareCardProps) {
  const spec = getShareFormatSpec(format);
  const L = spec.layout;
  const theme = THEMES[template] ?? THEMES.signature;

  const numericStreak = Number(authoritativeStreak);
  const streak = Number.isFinite(numericStreak) ? Math.max(0, Math.floor(numericStreak)) : 0;

  const firstName = getFirstName(userName, userEmail);
  const milestone = getMilestoneCopy(streak);
  const cells = buildLast7Days({ completedDates, completedToday });
  const showDots = shouldShowDotGrid(streak);

  const resolvedHabitName = (habitName || "").trim();
  const HabitIcon = getHabitIconComponent(habitIcon, resolvedHabitName);
  const habitTheme = getHabitColorTheme(habitColor, resolvedHabitName);

  const streakFontSize = getStreakFontSize(streak, L.streak);

  return (
    <div
      ref={cardRef}
      id="oneday-share-card"
      data-testid="oneday-share-card"
      data-format={spec.id}
      className={`relative flex flex-col overflow-hidden select-none font-sans box-border ${className}`}
      style={{
        width: spec.width,
        height: spec.height,
        backgroundColor: theme.background,
      }}
    >
      {/* Frame + warm signature glow. Kept behind all content. */}
      <div
        className="absolute pointer-events-none rounded-full"
        style={{ display: theme.glow ? "block" : "none", inset: 0, background: theme.glow ?? undefined }}
      />
      <div
        className="absolute pointer-events-none"
        style={{
          inset: 28,
          borderRadius: 48,
          border: `1px solid ${theme.frame}`,
        }}
      />

      <div
        className="relative z-10 flex flex-1 flex-col justify-between"
        style={{ padding: `${L.padY}px ${L.padX}px` }}
      >
        {/* TOP: logo + wordmark, first name */}
        <header className="flex w-full items-center justify-between">
          <div className="flex items-center" style={{ gap: 18 }}>
            <MonolithLogo size={L.logo} aria-hidden="true" />
            <span
              className="font-display font-black tracking-tight text-white"
              style={{ fontSize: L.wordmark, letterSpacing: "-0.02em" }}
            >
              OneDay
            </span>
          </div>

          {firstName ? (
            <span
              className="font-mono font-bold uppercase text-white"
              style={{ fontSize: L.firstName, letterSpacing: "0.16em", opacity: 0.62 }}
            >
              {firstName}
            </span>
          ) : null}
        </header>

        {/* HERO: flame, streak number, "day streak" */}
        <main className="flex flex-1 flex-col items-center justify-center text-center">
          <Flame
            size={L.flame}
            strokeWidth={1.6}
            fill="currentColor"
            className="shrink-0"
            style={{ color: theme.accent }}
            aria-hidden="true"
          />
          <div
            className="font-display font-black tabular-nums"
            data-testid="share-streak-number"
            style={{
              fontSize: streakFontSize,
              lineHeight: 0.86,
              letterSpacing: "-0.05em",
              color: theme.accent,
              marginTop: Math.round(L.flame * 0.06),
            }}
          >
            {streak}
          </div>
          <div
            className="font-display font-bold text-white"
            style={{ fontSize: L.streakLabel, letterSpacing: "-0.02em", lineHeight: 1.05 }}
          >
            day streak
          </div>

          {resolvedHabitName ? (
            <div
              className="inline-flex items-center"
              style={{
                marginTop: Math.round(L.milestone * 0.7),
                gap: Math.round(L.chip * 0.4),
                padding: `${Math.round(L.chip * 0.34)}px ${Math.round(L.chip * 0.7)}px`,
                borderRadius: 999,
                backgroundColor: theme.surface,
                border: `1px solid ${theme.surfaceBorder}`,
                maxWidth: spec.width - L.padX * 3,
              }}
            >
              {/* Habit colour lives on the icon only. */}
              <HabitIcon size={Math.round(L.chip * 1.15)} className={habitTheme.text} aria-hidden="true" />
              <span
                className="truncate font-mono font-bold uppercase text-white"
                style={{ fontSize: L.chip, letterSpacing: "0.1em" }}
              >
                {resolvedHabitName}
              </span>
            </div>
          ) : null}
        </main>

        {/* BOTTOM BLOCK: milestone, 7-day dots, call to action */}
        <div className="flex w-full flex-col" style={{ gap: Math.round(L.padY * 0.55) }}>
        <section className="flex w-full flex-col items-center text-center">
          <p
            className={`font-bold ${template === "editorial" ? "font-serif italic" : "font-sans"}`}
            data-testid="share-milestone"
            style={{
              fontSize: L.milestone,
              lineHeight: 1.2,
              color: "rgba(255,255,255,0.94)",
              letterSpacing: "-0.01em",
              maxWidth: spec.width - L.padX * 2,
            }}
          >
            {milestone}
          </p>

          {showDots ? (
            <div
              className="flex items-center justify-center"
              data-testid="share-dot-row"
              style={{ marginTop: Math.round(L.milestone * 0.9), gap: L.dotGap }}
            >
              {cells.map((cell) => (
                <div
                  key={cell.date}
                  data-testid={`share-dot-${cell.date}`}
                  data-done={cell.done ? "true" : "false"}
                  data-today={cell.isToday ? "true" : "false"}
                  title={cell.date}
                  className="relative flex items-center justify-center"
                  style={{ width: L.dot, height: L.dot }}
                >
                  {cell.isToday ? (
                    <span
                      className="absolute rounded-full border-2 border-white/55"
                      style={{ inset: -Math.round(L.dot * 0.16) }}
                    />
                  ) : null}
                  <span
                    className="rounded-full"
                    style={{
                      width: L.dot,
                      height: L.dot,
                      backgroundColor: cell.done ? theme.accent : "transparent",
                      border: cell.done ? "none" : "2px solid rgba(255,255,255,0.26)",
                    }}
                  />
                </div>
              ))}
            </div>
          ) : null}
        </section>

        {/* BOTTOM: call to action + QR */}
        <footer className="flex w-full items-end justify-between" style={{ gap: Math.round(L.padX * 0.5) }}>
          <div className="min-w-0">
            <div
              className="font-display font-black text-white"
              data-testid="share-cta"
              style={{ fontSize: L.cta, lineHeight: 1.05, letterSpacing: "-0.03em" }}
            >
              {SHARE_CTA}
            </div>
            <div
              className="font-mono font-medium"
              data-testid="share-url"
              style={{
                fontSize: L.url,
                marginTop: Math.round(L.url * 0.4),
                color: theme.muted,
                letterSpacing: "0.01em",
              }}
            >
              {SHARE_DOMAIN_LABEL}
            </div>
          </div>

          <QrCode size={L.qr} />
        </footer>
        </div>
      </div>
    </div>
  );
}

export default ShareCard;
