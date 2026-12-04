// crypto.randomUUID only exists in secure contexts (https or localhost). The
// studio is routinely opened over plain HTTP — e.g. through Tailscale Serve —
// where it is undefined, so fall back to getRandomValues, which is available
// in every context, and keep the same RFC 4122 v4 shape.
export const uuid = () => {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => {
    const r = c.getRandomValues(new Uint8Array(1))[0] & 15;
    return (ch === 'x' ? r : (r & 3) | 8).toString(16);
  });
};
