/**
 * Consistent JSON for every model: expose `id` instead of `_id`, drop `__v`,
 * and never serialise secrets even if a query selected them.
 */
export function toJSONPlugin(schema) {
  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform(_doc, ret) {
      delete ret._id;
      delete ret.passwordHash;
      return ret;
    },
  });
}
