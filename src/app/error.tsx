"use client";

import { useEffect } from "react";
import { toUserFacingError, reportError } from "@/lib/userFacingError";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const safe = toUserFacingError(error);

  useEffect(() => {
    reportError(error, "route");
  }, [error]);

  return (
    <div className="min-h-[40vh] flex flex-col items-center justify-center gap-2 p-6 text-center">
      <h2 className="text-lg font-semibold">{safe.title}</h2>
      <p className="text-sm text-muted-foreground">{safe.message}</p>
      <button onClick={reset} className="mt-2 px-4 py-2 border rounded">
        Try again
      </button>
    </div>
  );
}
