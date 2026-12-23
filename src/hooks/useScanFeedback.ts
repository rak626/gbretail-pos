import { useCallback, useEffect, useRef, useState } from "react";
import { useCartStore } from "@/store/cartStore";
import { formatLooseQty } from "@/lib/format";
import { isScanMuted, playScanBeep, setScanMuted } from "@/lib/scanFeedback";

const FLASH_MS = 650;

/**
 * Turns the store's lastAdded token into a beep, a row flash and a polite
 * announcement. The initial token is ignored so mounting stays silent.
 */
export function useScanFeedback() {
  const lastAdded = useCartStore((s) => s.lastAdded);
  const [muted, setMuted] = useState(false);
  const [flashIndex, setFlashIndex] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const seen = useRef(0);

  useEffect(() => setMuted(isScanMuted()), []);

  useEffect(() => {
    if (lastAdded.seq === 0 || lastAdded.seq === seen.current) return;
    seen.current = lastAdded.seq;
    playScanBeep();
    setFlashIndex(lastAdded.index);
    const qty =
      lastAdded.weight != null && lastAdded.weight > 0
        ? ` ${formatLooseQty(lastAdded.weight)}`
        : lastAdded.quantity && lastAdded.quantity > 1
          ? ` × ${lastAdded.quantity}`
          : "";
    setAnnouncement(`Added ${lastAdded.name}${qty}`);
    const timer = setTimeout(() => setFlashIndex(null), FLASH_MS);
    return () => clearTimeout(timer);
  }, [lastAdded]);

  const toggleMuted = useCallback(() => {
    setMuted((current) => {
      const next = !current;
      setScanMuted(next);
      return next;
    });
  }, []);

  return { flashIndex, announcement, muted, toggleMuted };
}
