import Link from "next/link";
import { Button } from "@/components/ui/button";

/** An unknown address, or a policy or customer the viewer can't see (services answer "not found" rather than "forbidden"). */
export default function NotFound() {
  return (
    <div className="flex min-h-[60svh] items-center justify-center p-6">
      <div className="max-w-md space-y-3 rounded-xl bg-card p-8 text-center ring-1 ring-foreground/10">
        <h1 className="page-title">Page not found</h1>
        <p className="text-sm text-muted-foreground">It may have been removed, or it belongs to another account.</p>
        <Button asChild>
          <Link href="/">Go to your dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
