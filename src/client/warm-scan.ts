// The home page starts the text recognition early, but the code that reads the screenshots (scan.ts, with the words
// of every language it knows) is only fetched at that moment: a visit that never picks a picture does not carry it.

/** `warmScan` of scan.ts, fetched first. Errors wait for the real scan, which reports them. */
export function warmScan(locale: string): void {
  import('./scan.ts').then((scan) => scan.warmScan(locale), () => undefined);
}
