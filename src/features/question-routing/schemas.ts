import { z } from "zod";

import { ROUTING_MESSAGES } from "./messages";

// Saving the rule of one option (US 1.2.2 AC1). The same schema runs in the
// form and on the server (ADR-0007).

/** The form's value for "no rule" (default order). */
export const DEFAULT_ORDER_VALUE = "";

/** The form's value for "Formu bitir": choosing the option ends the form (AC1). */
export const END_FORM_VALUE = "end";

export const routeFormSchema = z.object({
  // "" (default order) and "end" (end the form) are fixed values; anything
  // else must be a question id.
  targetQuestionId: z
    .string({ error: ROUTING_MESSAGES.invalidForm })
    .trim()
    .pipe(
      z.union(
        [
          z.literal(DEFAULT_ORDER_VALUE),
          z.literal(END_FORM_VALUE),
          z.guid({ error: ROUTING_MESSAGES.invalidForm }),
        ],
        { error: ROUTING_MESSAGES.invalidForm },
      ),
    ),
});

export type RouteFormInput = z.input<typeof routeFormSchema>;

/** What is written to the option: a target question, the end of the form, or neither. */
export type RouteChoice = { nextQuestionId: string | null; endsForm: boolean };

/** The form value → the two columns of question_options. */
export function toRouteChoice(value: string): RouteChoice {
  if (value === END_FORM_VALUE) return { nextQuestionId: null, endsForm: true };
  if (value === DEFAULT_ORDER_VALUE) return { nextQuestionId: null, endsForm: false };
  return { nextQuestionId: value, endsForm: false };
}

/** The saved columns → the form value (the select's value). */
export function toRouteValue(option: RouteChoice): string {
  if (option.endsForm) return END_FORM_VALUE;
  return option.nextQuestionId ?? DEFAULT_ORDER_VALUE;
}
