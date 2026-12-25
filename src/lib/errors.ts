/** The record does not exist, or belongs to another workspace. The two look the same on purpose. */
export class NotFoundError extends Error {
  constructor() {
    super("Not found");
  }
}

/** Something the person can fix. `field` is the name of the form field, if there is one. */
export class InputError extends Error {
  constructor(message: string, readonly field?: string) {
    super(message);
  }
}
