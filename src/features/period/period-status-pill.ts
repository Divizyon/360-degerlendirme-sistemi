// Status pill of the period page header only (prototype wording, task 032):
// "Dolduruluyor" for an open period, with a lock icon. The shared status names
// (`@/lib/status-labels`, Tech Lead decision) are not changed; every other
// screen keeps them.
import {
  CheckCircle2,
  CircleHelp,
  Globe,
  Lock,
  LockOpen,
  PencilLine,
  type LucideIcon,
} from "lucide-react";

import type { PeriodListStatus } from "./period-status";

export type PeriodStatusPill = { label: string; icon: LucideIcon };

export const PERIOD_STATUS_PILLS: Record<PeriodListStatus, PeriodStatusPill> = {
  draft: { label: "Taslak", icon: PencilLine },
  active: { label: "Dolduruluyor", icon: LockOpen },
  closed: { label: "Kapandı", icon: Lock },
  approved: { label: "Onaylandı", icon: CheckCircle2 },
  published: { label: "Yayımlandı", icon: Globe },
  unknown: { label: "Bilinmiyor", icon: CircleHelp },
};

export function periodStatusPill(status: PeriodListStatus): PeriodStatusPill {
  return PERIOD_STATUS_PILLS[status] ?? PERIOD_STATUS_PILLS.unknown;
}
