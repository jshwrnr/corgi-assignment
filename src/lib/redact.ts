const EMAIL = /[^\s<>()"'@,;:]+@[^\s<>()"'@,;:]+\.[A-Za-z]{2,}/g;

/** Removes email addresses from a string (logs and evidence pages are shown to reviewers). */
export function redactEmails(s: string): string {
  return s.replace(EMAIL, "<redacted email>");
}

/** Deep-redacts email addresses in any JSON-like value. */
export function redactEmailsDeep<T>(value: T): T {
  return JSON.parse(redactEmails(JSON.stringify(value))) as T;
}
