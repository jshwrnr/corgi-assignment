import { cn } from "@/lib/utils";

/** "Harbor Lane Insurance" → "HL": the first letters of the first two words that start with a letter. */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((p) => /^[a-z]/i.test(p))
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

/**
 * An organization's (brokerage's or business's) initials in a circle: 32px, or 24px when small. `solid` (black) marks
 * the organization you're working in; `muted` (grey with a border, like the user's avatar) is for lists of them.
 */
export function OrganizationLogo({ name, small = false, tone = "solid" }: { name: string; small?: boolean; tone?: "solid" | "muted" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-semibold",
        tone === "solid"
          ? // `!`: a highlighted menu item recolours all its descendants' text (the kit's dropdown item), which would hide the initials.
            "bg-primary text-primary-foreground!"
          : "border border-border bg-sidebar-accent text-sidebar-accent-foreground",
        small ? "size-6 text-[0.625rem]" : "size-8 text-xs",
      )}
    >
      {initials(name)}
    </span>
  );
}
