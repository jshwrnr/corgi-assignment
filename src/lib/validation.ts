import { z } from "zod";
import { parseCalendarDate } from "@/domain/dates";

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

export const reason = z.string().trim().min(5, "Add a short reason (at least 5 characters).");
