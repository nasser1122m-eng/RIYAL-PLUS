import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@/app/shim/start";

/** Calls a server function and re-runs it when the payload changes. */
export function useServerData(fn, payload) {
  const call = useServerFn(fn);
  // Kept in refs so a new function identity never re-triggers the effect: the
  // payload key alone decides when the data is fetched again.
  const callRef = useRef(call);
  callRef.current = call;
  const payloadRef = useRef(payload);
  payloadRef.current = payload;
  const key = JSON.stringify(payload ?? null);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const value = payloadRef.current ? await callRef.current({ data: payloadRef.current }) : await callRef.current();
      setData(value);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, loading, error, reload };
}