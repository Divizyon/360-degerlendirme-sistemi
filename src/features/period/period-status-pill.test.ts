import { Globe, Lock, LockOpen, PencilLine } from "lucide-react";
import { describe, expect, it } from "vitest";

import { getPeriodStatusMeta } from "@/lib/status-labels";

import { periodStatusPill } from "./period-status-pill";

describe("periodStatusPill", () => {
  it("uses the prototype wording and icons", () => {
    expect(periodStatusPill("active")).toEqual({ label: "Dolduruluyor", icon: LockOpen });
    expect(periodStatusPill("closed")).toEqual({ label: "Kapandı", icon: Lock });
    expect(periodStatusPill("draft")).toEqual({ label: "Taslak", icon: PencilLine });
    expect(periodStatusPill("published")).toEqual({ label: "Yayımlandı", icon: Globe });
    expect(periodStatusPill("approved").label).toBe("Onaylandı");
    expect(periodStatusPill("unknown").label).toBe("Bilinmiyor");
  });

  it("leaves the shared status names alone", () => {
    expect(getPeriodStatusMeta("active").label).toBe("Açık");
  });
});
