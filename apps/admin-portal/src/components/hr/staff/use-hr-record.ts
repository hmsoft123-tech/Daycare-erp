"use client";

import { toast } from "sonner";
import { useApiClient } from "@/lib/api";
import { apiErrorMessage } from "@/lib/admissions-api";
import { useHrInvalidate } from "@/lib/hr-lists";

/**
 * Sends one HR write (POST by default), shows the outcome, and reloads the HR lists
 * so the new record comes back from the API. Resolves to the response, or null on failure.
 */
export function useHrRecord() {
  const api = useApiClient();
  const invalidate = useHrInvalidate();

  return async function record<T = unknown>(
    path: string,
    body: unknown,
    success: string,
    method: "post" | "put" | "patch" = "post"
  ): Promise<T | null> {
    try {
      const res = await api[method]<T>(path, body);
      toast.success(success);
      return (res ?? ({} as T));
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not save."));
      return null;
    } finally {
      invalidate();
    }
  };
}
