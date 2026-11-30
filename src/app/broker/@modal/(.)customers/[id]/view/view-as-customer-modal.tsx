"use client";

import { Eye, X } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/** Large read-only window onto the customer's portal. Closing goes back to the page it was opened from. */
export function ViewAsCustomerModal({ businessName, contactName, children }: { businessName: string; contactName: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <Dialog defaultOpen onOpenChange={(open) => !open && router.back()}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden bg-background p-0 sm:max-w-6xl"
      >
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 bg-foreground px-5 py-3 text-sm text-background">
          <div className="flex min-w-0 items-center gap-2">
            <Eye className="size-4 shrink-0" />
            <DialogTitle className="truncate text-sm font-normal">
              Viewing as <span className="font-medium">{businessName}</span>
            </DialogTitle>
            <DialogDescription className="truncate text-background/70 max-sm:sr-only">— read-only. These are {contactName}'s screens.</DialogDescription>
          </div>
          <DialogClose asChild>
            <Button size="sm" variant="secondary">
              <X /> Close
            </Button>
          </DialogClose>
        </header>
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="mx-auto w-full max-w-5xl space-y-6">{children}</div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
