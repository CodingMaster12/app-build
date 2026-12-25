/** A problem the person can fix. Its message is safe to show. */
export class UserError extends Error {}
/** Used for both "does not exist" and "not yours", so ids cannot be probed. */
export class NotFound extends UserError {
  constructor() {
    super("We could not find that. It may have been removed, or you may not have access.");
  }
}
