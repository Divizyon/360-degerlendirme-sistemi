// Shared form styles for period screens. Kept in a plain module (not in a
// "use client" file) so both Server and Client Components can import it.

// Same look as <Input>. There is no shadcn Select in the project yet, so a
// native <select> is used to avoid adding a new package.
export const selectClassName =
  "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none disabled:cursor-not-allowed disabled:opacity-45 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm";
