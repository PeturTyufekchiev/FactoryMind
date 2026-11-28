import { useEffect, useState } from "react";
/** A short first-load identity transition, never repeated on navigation or clicks. */
export function useBootLoading(minimumMs = 800) {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setLoading(false), minimumMs);
    return () => clearTimeout(timer);
  }, [minimumMs]);
  return loading;
}
