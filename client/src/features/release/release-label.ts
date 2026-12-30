export interface Release {
  /** Goes up by one with every merge into main. Empty outside the released image. */
  number?: string;
  commit?: string;
  /** ISO 8601 */
  mergedAt?: string;
}

const mergeTime = new Intl.DateTimeFormat("id-ID", {
  day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta",
});

export function releaseLabel({ number, commit, mergedAt }: Release): string {
  if (!number) return "Versi uji";
  const time = mergedAt ? `${mergeTime.format(new Date(mergedAt))} WIB` : "";
  return [`Versi ${number}`, time, commit?.slice(0, 7)].filter(Boolean).join(" · ");
}
