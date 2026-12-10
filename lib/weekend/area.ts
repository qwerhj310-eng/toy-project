const PROVINCE = /(도|특별자치도)$/;
const METRO = /(특별시|광역시|특별자치시)$/;
const CITY = /(시|군)$/;
const DISTRICT = /구$/;
const NEIGHBORHOOD = /(동|가|읍|면|리)$/;

function neighborhoodOf(address: string) {
  // Road addresses end with "(권선동)" or "(죽전동, 4층)".
  const paren = address.match(/\(([^)]+)\)\s*$/)?.[1].split(",")[0].trim();
  if (paren && NEIGHBORHOOD.test(paren)) return paren;
  // Lot addresses carry it as a token: "경기도 의정부시 민락동 806".
  return address.split(/\s+/).find((t) => /(동|읍|면)$/.test(t) && !/\d/.test(t));
}

/** "경기도 수원시 권선구 효원로 16 (권선동)" → "수원시 권선구 권선동". */
export function areaFromAddress(...addresses: (string | null | undefined)[]) {
  const primary = addresses.find((a) => a?.trim())?.trim();
  if (!primary) return undefined;

  const parts: string[] = [];
  for (const token of primary.split(/\s+/).slice(0, 3)) {
    if (PROVINCE.test(token) && parts.length === 0) continue;
    if (METRO.test(token)) parts.push(token.replace(METRO, ""));
    else if (CITY.test(token) || DISTRICT.test(token)) parts.push(token);
    else break;
  }

  const neighborhood = addresses.map((a) => (a ? neighborhoodOf(a.trim()) : undefined)).find(Boolean);
  if (neighborhood && !parts.includes(neighborhood)) parts.push(neighborhood);
  return parts.length ? parts.join(" ") : undefined;
}
