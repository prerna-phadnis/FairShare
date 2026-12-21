/** Escape user input before using it in a MongoDB $regex, so "(" or ".*" are matched literally. */
export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
