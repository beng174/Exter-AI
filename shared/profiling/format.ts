export function profileValueText(value: unknown): string {
  if (value === null || value === undefined) return "Not assessed";
  if (typeof value === "number")
    return value.toLocaleString("en-GB", { maximumFractionDigits: 2 });
  if (typeof value === "string")
    return /^[a-z]+(?:_[a-z]+)+$/.test(value)
      ? value.replaceAll("_", " ")
      : value;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map(profileValueText).join(", ");
  if (typeof value === "object") {
    const v = value as any;
    if (typeof v.choice === "string")
      return v.choice === "Other" ? `Other: ${v.other}` : v.choice;
    return Object.entries(v)
      .map(
        ([k, x]) => `${k.replace(/([A-Z])/g, " $1")}: ${profileValueText(x)}`,
      )
      .join(" · ");
  }
  return "Not assessed";
}
