import { z } from "zod";
import { isAddOn } from "@/domain/catalog";
import { parseCalendarDate } from "@/domain/dates";
import { err } from "@/domain/result";
import type { CoverageCode } from "@/domain/types";

export const calendarDate = z.string().refine(
  (s) => {
    try {
      parseCalendarDate(s);
      return true;
    } catch {
      return false;
    }
  },
  { message: "Enter a valid date." },
);

export const idempotencyKey = z.uuid();

/** An add-on coverage code, checked against the price list. */
export const addOnCode = z.custom<CoverageCode>(isAddOn, { message: "Choose an add-on coverage." });

/** A failed parse as a service error: the first problem's message. */
export const invalidInput = (e: z.ZodError, fallback = "Check the form.") => err<never>("invalid_input", e.issues[0]?.message ?? fallback);

export const reason = z.string().trim().min(5, "Add a short reason (at least 5 characters).").max(500, "Keep the reason under 500 characters.");
