const OBJECT_ID = /^[a-f\d]{24}$/i;

/** Strict check: mongoose.isValidObjectId() also accepts any 12-character string. */
export const isObjectId = (value) => typeof value === 'string' && OBJECT_ID.test(value);
