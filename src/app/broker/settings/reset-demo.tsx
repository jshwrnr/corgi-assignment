"use client";

import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { resetDemoAction } from "@/server/actions/demo";

export function ResetDemo({ organizationName }: { organizationName: string }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const reset = () =>
    startTransition(async () => {
      setError(null);
      try {
        const r = await resetDemoAction();
        if (!r.ok) return setError(r.error.message);
        toast.success("Demo reset. Maple & Rye is ready for the debrief scenario.");
        setOpen(false);
        router.push("/broker/policies");
      } catch {
        setError("The reset didn't finish. Try again.");
      }
    });

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <RotateCcw /> Reset demo
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset the demo?</DialogTitle>
            <DialogDescription>
              This deletes every customer, policy, charge and payment in {organizationName} and recreates its three demo businesses. Customers you created there lose
              their logins. Other organizations and the Integrations log (real Stripe and Resend events) are kept.
            </DialogDescription>
          </DialogHeader>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Keep everything
            </Button>
            <Button variant="destructive" onClick={reset} disabled={pending}>
              {pending ? "Resetting…" : "Reset demo"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
