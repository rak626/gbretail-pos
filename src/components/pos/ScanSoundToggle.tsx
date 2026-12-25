"use client";

import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isScanMuted, setScanMuted } from "@/lib/scanFeedback";

/**
 * Scan-sound mute toggle for the top bar. Reads/writes the same persisted
 * preference `playScanBeep` checks on every beep, so it stays in sync with
 * the sound actually played. Shown only on the billing route (callers gate
 * on pathname) — the preference itself still applies everywhere scans happen.
 */
export default function ScanSoundToggle() {
  const [muted, setMuted] = useState(false);

  useEffect(() => setMuted(isScanMuted()), []);

  const toggle = () => {
    const next = !muted;
    setMuted(next);
    setScanMuted(next);
  };

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={muted ? "Unmute scan sound" : "Mute scan sound"}
      aria-pressed={muted}
      title={muted ? "Unmute scan sound" : "Mute scan sound"}
      onClick={toggle}
      className="text-muted-foreground hover:text-foreground hover:bg-muted"
    >
      {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
    </Button>
  );
}
