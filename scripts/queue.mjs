/* Changes that must not overlap: each job waits for the one before it, and an error doesn't stop the next. */

/**
 * @param {string} what  Named in the console if a job fails
 * @returns {(job: () => any) => Promise<void>}
 */
export function serialQueue(what) {
  let last = Promise.resolve();
  return job => {
    last = last.then(job).catch(err => console.error(`TCS 1e Toolkit | ${what} failed`, err));
    return last;
  };
}
