// Screenshots dropped on the home page are read by the form, which owns the scan, the marks and the draft.
// The home page hands the files over here and opens the form; the form takes them once on arrival.
let pending: File[] | null = null;

/** Keeps the image files for the form, which reads as many as it can and says how many it left out. Anything that is not an image is left out. */
export function handOverScreenshots(files: readonly File[]): number {
  const images = files.filter((file) => file.type.startsWith('image/'));
  pending = images.length ? images : null;
  return images.length;
}

/** The screenshots handed over by the home page, once. */
export function takeScreenshots(): File[] | null {
  const files = pending;
  pending = null;
  return files;
}
