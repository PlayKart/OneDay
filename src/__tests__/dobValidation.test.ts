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

describe("DOB date field · impossible dates", () => {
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

describe("DOB date field · markup", () => {
  it("uses one native date field, not three text fields", () => {
    const modal = source("../components/OnboardingModal.tsx");
    assert.match(modal, /type="date"/);
    assert.doesNotMatch(modal, /autoComplete="bday-day"/);
    assert.doesNotMatch(modal, /placeholder="Day"/);
    assert.doesNotMatch(modal, /placeholder="Month"/);
    assert.doesNotMatch(modal, /placeholder="Year"/);
  });

  it("keeps a dark picker and today as the latest date", () => {
    const modal = source("../components/OnboardingModal.tsx");
    assert.match(modal, /\[color-scheme:dark\]/);
    assert.match(modal, /max=\{new Date\(\)\.toISOString\(\)\.slice\(0, 10\)\}/);
  });

  it("keeps the field full width and able to shrink", () => {
    const modal = source("../components/OnboardingModal.tsx");
    assert.match(modal, /dob-input h-12 min-w-0 w-full/);
  });

  it("shows the invalid-date message in the UI", () => {
    const modal = source("../components/OnboardingModal.tsx");
    assert.match(modal, /That date doesn't exist\. Check the day and month\./);
  });
});