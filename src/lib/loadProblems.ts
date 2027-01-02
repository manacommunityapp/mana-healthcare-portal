export interface LoadProblems {
  /** Names of the parts that did not load. */
  failed: ReadonlySet<string>;
  /** Parts the server refused, because this account lacks the permission. */
  refused: string[];
  /** Parts that failed for any other reason and may work on another try. */
  broken: string[];
}

export const NO_PROBLEMS: LoadProblems = { failed: new Set(), refused: [], broken: [] };

function isRefusal(reason: unknown): boolean {
  return typeof reason === 'object' && reason !== null && (reason as { status?: unknown }).status === 403;
}

/** Sorts the results of Promise.allSettled into parts that were refused and parts that broke. `names` follows the same order. */
export function findLoadProblems(names: string[], results: PromiseSettledResult<unknown>[]): LoadProblems {
  const refused: string[] = [];
  const broken: string[] = [];
  results.forEach((result, index) => {
    if (result.status === 'rejected') (isRefusal(result.reason) ? refused : broken).push(names[index]);
  });
  return { failed: new Set([...refused, ...broken]), refused, broken };
}

/** "bills", "bills and polls", "bills, polls and surveys" */
export function joinNames(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
