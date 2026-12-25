/** Extracts a server error message from a $fetch error or returns a localized fallback. */
export function getApiErrorMessage(err: unknown, fallback: string): string {
  const error = err as { data?: { message?: string }; message?: string } | null;
  const serverMessage = error?.data?.message;
  if (typeof serverMessage === 'string' && serverMessage.trim().length > 0) {
    return serverMessage;
  }
  return fallback;
}
