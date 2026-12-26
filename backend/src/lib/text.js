/** Escapes text so that MongoDB treats it as plain characters, not as a pattern. */
export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
