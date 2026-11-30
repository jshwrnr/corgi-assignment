"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export function EventPayloadDialog({ type, eventId, payload }: { type: string; eventId: string; payload: unknown }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          Payload
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-mono">{type}</DialogTitle>
          <DialogDescription className="font-mono text-xs">id {eventId}</DialogDescription>
        </DialogHeader>
        <pre className="max-h-[60vh] overflow-auto rounded-xl bg-muted p-3 text-xs">{JSON.stringify(payload, null, 2)}</pre>
      </DialogContent>
    </Dialog>
  );
}
