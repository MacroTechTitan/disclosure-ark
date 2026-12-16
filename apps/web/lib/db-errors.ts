/** Turns a PostgREST/Postgres error into a sentence for the person who caused it. */
export function friendlyDbError(error: { code?: string; message?: string } | null | undefined): string {
  if (!error) return 'Something went wrong.';
  switch (error.code) {
    case '23505':
      return 'You already have an open request of this kind. We will be in touch about it.';
    case '23514':
      return 'Some fields are missing or too long. Check the form and try again.';
    case '42501':
      return error.message && !/permission denied/i.test(error.message)
        ? capitalise(error.message)
        : 'You are not allowed to do that from this session.';
    default:
      return error.message ? capitalise(error.message) : 'Something went wrong.';
  }
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/\.?$/, '.');
