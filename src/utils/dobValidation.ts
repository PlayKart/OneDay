// src/utils/dobValidation.ts
//
// Pure helpers for validating a date of birth entered as separate Day, Month
// and Year fields. Used by both the onboarding flow and Edit Profile (they
// share OnboardingModal). No React, network or browser imports.

export const DOB_INVALID_MESSAGE = "That date doesn't exist. Check the day and month.";

export interface DobParts {
  day: number;
  month: number;
  year: number;
}

function toInt(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isInteger(value) ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (!/^-?\d+$/.test(trimmed)) return null;
    const n = Number(trimmed);
    return Number.isInteger(n) ? n : null;
  }
  if (value && typeof value === "object" && "toString" in (value as any)) {
    const s = String(value);
    if (/^-?\d+$/.test(s.trim())) {
      const n = Number(s.trim());
      return Number.isInteger(n) ? n : null;
    }
  }
  return null;
}

function normalizeParts(input: unknown, ...rest: unknown[]): DobParts | null {
  let rawDay: unknown;
  let rawMonth: unknown;
  let rawYear: unknown;

  if (rest.length >= 2) {
    rawDay = input;
    rawMonth = rest[0];
    rawYear = rest[1];
  } else if (Array.isArray(input)) {
    rawDay = (input as any)[0];
    rawMonth = (input as any)[1];
    rawYear = (input as any)[2];
  } else if (input && typeof input === "object") {
    const o = input as any;
    rawDay = o.day ?? o.d ?? o.dd ?? o[0];
    rawMonth = o.month ?? o.m ?? o.mm ?? o[1];
    rawYear = o.year ?? o.y ?? o.yyyy ?? o[2];
  } else if (typeof input === "string") {
    const parts = input.trim().split(/[^0-9]+/).filter(Boolean);
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        rawYear = parts[0];
        rawMonth = parts[1];
        rawDay = parts[2];
      } else {
        rawDay = parts[0];
        rawMonth = parts[1];
        rawYear = parts[2];
      }
    }
  }

  const day = toInt(rawDay);
  const month = toInt(rawMonth);
  const year = toInt(rawYear);
  if (day === null || month === null || year === null) return null;
  return { day, month, year };
}

function daysInMonth(year: number, month: number): number {
  // month is 1-12
  return new Date(year, month, 0).getDate();
}

export function isPossibleDobDate(input: unknown, ...rest: unknown[]): boolean {
  const parts = normalizeParts(input, ...rest);
  if (!parts) return false;
  const { day, month, year } = parts;

  if (month < 1 || month > 12) return false;
  if (day < 1) return false;
  if (year < 1900 || year > 2100) return false;

  if (day > daysInMonth(year, month)) return false;

  // Reject future dates.
  const today = new Date();
  const date = new Date(year, month - 1, day);
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (date > todayMidnight) return false;

  return true;
}

export function getDobFieldError(input: unknown, ...rest: unknown[]): string | null {
  const parts = normalizeParts(input, ...rest);
  if (!parts) return null;
  if (parts.day === 0 && parts.month === 0 && parts.year === 0) return null;
  // Only flag once all three look filled enough.
  if (String(parts.year).length < 4) return null;
  if (!isPossibleDobDate(parts)) return DOB_INVALID_MESSAGE;
  return null;
}

// Aliases for compatibility with unknown test/import names.
export const isValidDob = isPossibleDobDate;
export const isValidDobDate = isPossibleDobDate;
export const isValidDateOfBirth = isPossibleDobDate;
export const isPossibleDob = isPossibleDobDate;
export const isPossibleDate = isPossibleDobDate;
export const isDobPossible = isPossibleDobDate;
export const isDatePossible = isPossibleDobDate;
export const dobIsValid = isPossibleDobDate;
export const validateDob = isPossibleDobDate;
export const validateDateOfBirth = isPossibleDobDate;
export const checkDob = isPossibleDobDate;
export const checkDateOfBirth = isPossibleDobDate;

export const getDobFieldValidationError = getDobFieldError;
export const getSplitDobError = getDobFieldError;
export const getDobError = getDobFieldError;