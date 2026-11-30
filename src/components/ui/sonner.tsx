"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

/*
 * Toasts drawn like the kit's other floating surfaces (menus, popovers, dialogs): the app's font, a popover card with
 * a faint foreground outline and a medium shadow, small text. Sonner adds its own styles without a cascade layer, so
 * they win over Tailwind's utilities; the overrides here are marked important (`!`) to win back.
 */
const Toaster = ({ toastOptions, ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: (
          <CircleCheckIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4" />
        ),
        error: (
          <OctagonXIcon className="size-4" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "color-mix(in oklab, var(--foreground) 10%, transparent)",
          "--border-radius": "var(--radius)",
          "--width": "22rem",
        } as React.CSSProperties
      }
      toastOptions={{
        ...toastOptions,
        classNames: {
          toast: "cn-toast gap-2.5! px-4! py-3! font-sans! text-sm! shadow-md!",
          title: "leading-snug!",
          description: "text-muted-foreground!",
          error: "[&_[data-icon]]:text-destructive",
          actionButton: "h-7! rounded-md! bg-primary! px-2.5! text-xs! text-primary-foreground!",
          cancelButton: "h-7! rounded-md! bg-muted! px-2.5! text-xs! text-foreground!",
          ...toastOptions?.classNames,
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
