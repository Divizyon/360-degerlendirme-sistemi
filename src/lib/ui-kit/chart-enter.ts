/** CSS delay as a share of the shared chart entry time (globals.css `--chart-enter-duration`). */
export function enterDelay(share: number): string {
  return `calc(var(--chart-enter-duration) * ${Number(share.toFixed(2))})`;
}
