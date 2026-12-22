// Optional look of an action button's trigger (text, icon, variant), so one
// page can follow its prototype while the action and dialog stay the same.
// Without it the button keeps its usual text and look.
import type * as React from "react";

import type { buttonVariants } from "@/components/ui/button";

export type ButtonTrigger = {
  label: string;
  icon?: React.ReactNode;
  variant?: NonNullable<Parameters<typeof buttonVariants>[0]>["variant"];
};
