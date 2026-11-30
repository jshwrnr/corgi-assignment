"use client";

import { MoreHorizontal } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { COVERAGES } from "@/domain/catalog";
import type { CoverageLine, PolicySnapshot } from "@/domain/types";
import { CorrectDateDialog } from "./correct-date-dialog";
import { VoidEndorsementDialog } from "./void-endorsement-dialog";

export function CoverageRowActions({ snapshot, line }: { snapshot: PolicySnapshot; line: CoverageLine }) {
  const [dialog, setDialog] = useState<"correct" | "void" | null>(null);
  if (snapshot.status !== "active" || COVERAGES[line.coverageCode].kind === "base") return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${COVERAGES[line.coverageCode].name}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setDialog("correct")}>Fix effective date</DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => setDialog("void")}>
            Remove (added by mistake)
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {/* Mounted only while open, so each opening starts from the current snapshot with a fresh idempotency key. */}
      {dialog === "correct" && <CorrectDateDialog snapshot={snapshot} line={line} open onOpenChange={(o) => setDialog(o ? "correct" : null)} />}
      {dialog === "void" && <VoidEndorsementDialog snapshot={snapshot} line={line} onOpenChange={(o) => setDialog(o ? "void" : null)} />}
    </>
  );
}
