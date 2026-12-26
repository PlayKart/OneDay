import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  DOB_INVALID_MESSAGE,
  isPossibleDobDate,
  getDobFieldError,
  getDobFieldValidationError,
} from "../utils/dobValidation";

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

describe("DOB split fields · impossible dates", () => {
  it("rejects 31/02/2005", () => {
    assert.equal(isPossibleDobDate("31", "02", "2005"), false);
    assert.equal(isPossibleDobDate(31, 2, 2005), false);
    assert.equal(getDobFieldError("31", "02", "2005"), DOB_INVALID_MESSAGE);
  });

  it("rejects 29 February in a non-leap year", () => {
    assert.equal(isPossibleDobDate("29", "02", "2005"), false);
    assert.equal(getDobFieldValidationError("29", "02", "2005"), DOB_INVALID_MESSAGE);
  });

  it("accepts 29 February in a leap year", () => {
    assert.equal(isPossibleDobDate("29", "02", "2004"), true);
    assert.equal(getDobFieldError("29", "02", "2004"), null);
  });

  it("rejects future dates", () => {
    const futureYear = new Date().getFullYear() + 1;
    assert.equal(isPossibleDobDate("01", "01", String(futureYear)), false);
  });

  it("accepts a valid past date", () => {
    assert.equal(isPossibleDobDate("15", "06", "2000"), true);
    assert.equal(getDobFieldError("15", "06", "2000"), null);
  });

  it("returns the documented message", () => {
    assert.equal(DOB_INVALID_MESSAGE, "That date doesn't exist. Check the day and month.");
  });
});

describe("DOB split fields · backspace and paste handling", () => {
  it("wires Backspace handling for Month and Year fields", () => {
    const modal = source("../components/OnboardingModal.tsx");
    assert.match(modal, /handleDobMonthKeyDown/);
    assert.match(modal, /handleDobYearKeyDown/);
    assert.match(modal, /e\.key === "Backspace"/);
  });

  it("keeps autocomplete tokens and sanitised paste handlers", () => {
    const modal = source("../components/OnboardingModal.tsx");
    assert.match(modal, /autoComplete="bday-day"/);
    assert.match(modal, /autoComplete="bday-month"/);
    assert.match(modal, /autoComplete="bday-year"/);
    assert.match(modal, /sanitizeDobDigits/);
  });

  it("shows the invalid-date message in the UI", () => {
    const modal = source("../components/OnboardingModal.tsx");
    assert.match(modal, /That date doesn't exist\. Check the day and month\./);
  });
});