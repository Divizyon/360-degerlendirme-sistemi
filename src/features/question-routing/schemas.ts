import { z } from "zod";

import { ROUTING_MESSAGES } from "./messages";

// Saving the rule of one option (US 1.2.2 AC1). The same schema runs in the
// form and on the server (ADR-0007).

/** The form's value for "no rule" (default order). */
export const DEFAULT_ORDER_VALUE = "";

export const routeFormSchema = z.object({
  // "" (default order) becomes null; anything else must be a question id.
  targetQuestionId: z
    .string({ error: ROUTING_MESSAGES.invalidForm })
    .trim()
    .transform((value) => (value === DEFAULT_ORDER_VALUE ? null : value))
    .pipe(z.guid({ error: ROUTING_MESSAGES.invalidForm }).nullable()),
});

export type RouteFormInput = z.input<typeof routeFormSchema>;
export type RouteInput = z.output<typeof routeFormSchema>;
