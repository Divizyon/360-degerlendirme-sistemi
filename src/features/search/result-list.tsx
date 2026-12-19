// Sonuç grubu listesi; hem öneri kutusunda hem /arama sayfasında kullanılır. Sunucu ve istemcide çalışır.
import Link from "next/link";

import type { SearchGroup, SearchItem } from "./search";

function ItemBody({ item }: { item: SearchItem }) {
  return (
    <>
      <span className="block truncate font-semibold text-[var(--text-primary)]">
        {item.title}
      </span>
      {item.subtitle ? (
        <span className="block truncate text-xs text-[var(--text-secondary)]">
          {item.subtitle}
        </span>
      ) : null}
    </>
  );
}

export function SearchResultList({
  groups,
  headingLevel = "h2",
  onNavigate,
}: {
  groups: readonly SearchGroup[];
  headingLevel?: "h2" | "h3";
  onNavigate?: () => void;
}) {
  const Heading = headingLevel;
  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => (
        <section
          key={group.kind}
          aria-labelledby={`search-group-${group.kind}`}
          className="flex flex-col gap-1"
        >
          <Heading
            id={`search-group-${group.kind}`}
            className="px-2 text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase"
          >
            {group.label}{" "}
            <span className="tabular-nums">({group.items.length})</span>
          </Heading>
          <ul className="flex flex-col">
            {group.items.map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                {item.href ? (
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    className="block rounded-[var(--radius-field)] px-2 py-2 text-sm hover:bg-[var(--bg-card)] focus-visible:bg-[var(--bg-card)] focus-visible:outline-2 focus-visible:outline-[var(--accent-default)]"
                  >
                    <ItemBody item={item} />
                  </Link>
                ) : (
                  <div className="px-2 py-2 text-sm">
                    <ItemBody item={item} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
