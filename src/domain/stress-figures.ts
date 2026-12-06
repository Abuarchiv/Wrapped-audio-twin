// The size of the stress test's first population, in one place, so that the sentence the site prints about it cannot go
// stale: test/helpers/populations.ts builds the population from these numbers, test/stress.test.ts counts the pairs of
// strangers it looks at and asserts that count equals `STRANGER_TRIES` and that no false connection appeared among them,
// and the home page and the match guide print `STRANGER_TRIES`. Change the population and the test fails until
// the numbers here say the same; there is no second copy of the number to forget.

/** People whose twin has not signed up, and pairs that are real twins, in the population the test measures without typing slips. */
export const STRESS_STRANGERS = 1400;
export const STRESS_PAIRS = 50;

/** The unordered pairs of people in a population of `people` of which `pairs` are real twins: every other pair is two strangers. */
export const strangerTries = (people: number, pairs: number): number => (people * (people - 1)) / 2 - pairs;

/** Pairs of strangers the first stress test looks at, and finds not one false connection among. */
export const STRANGER_TRIES = strangerTries(STRESS_STRANGERS + 2 * STRESS_PAIRS, STRESS_PAIRS);
