"use client";

// GET filtre formu, sayfa yenilenmeden (Efe rev29): gönderilince adres çubuğu
// `router.replace(..., { scroll: false })` ile değişir; sayfa başa atlamaz, yalnız sunucu yeni
// veriyi gönderir. JS yoksa ya da yüklenmeden önce düz <form method="get"> gibi çalışır.
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";

/** FormData'yı (tıklanan düğmenin name/value'su dahil) sorgu metnine çevirir; boş değerler atılır. */
export function softGetQuery(data: FormData): string {
  const params = new URLSearchParams();
  for (const [key, value] of data) {
    if (typeof value === "string" && value !== "") params.append(key, value);
  }
  return params.toString();
}

/** Uygulama yönlendiricisi yoksa (ör. sunucu render testi) null; o zaman düz form gönderimi olur. */
function useOptionalRouter() {
  try {
    return useRouter();
  } catch {
    return null;
  }
}

export function SoftGetForm({
  action,
  children,
  ...props
}: Omit<React.ComponentProps<"form">, "method" | "action" | "onSubmit"> & {
  /** Gidilecek yol; verilmezse geçerli sayfa. */
  action?: string;
}) {
  const router = useOptionalRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  return (
    <form
      method="get"
      action={action}
      aria-busy={pending || undefined}
      onSubmit={(event) => {
        if (!router) return;
        event.preventDefault();
        const native = event.nativeEvent as SubmitEvent;
        const submitter = native.submitter instanceof HTMLElement ? native.submitter : null;
        const query = softGetQuery(new FormData(event.currentTarget, submitter));
        const path = action ?? pathname ?? "";
        startTransition(() => router.replace(query ? `${path}?${query}` : path, { scroll: false }));
      }}
      {...props}
    >
      {children}
    </form>
  );
}
