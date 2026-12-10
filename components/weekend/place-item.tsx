import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { usePlaceSummary } from "@/components/weekend/place-summaries";
import type { Place, PlaceKind } from "@/lib/weekend/types";

const KIND_LABEL: Record<PlaceKind, string> = {
  tour: "관광지",
  culture: "문화시설",
  event: "행사·축제",
  shopping: "쇼핑",
  kidscafe: "키즈카페",
};

function shortDate(ymd: string) {
  return `${Number(ymd.slice(4, 6))}/${Number(ymd.slice(6, 8))}`;
}

export function PlaceItem({ place, status, actions }: { place: Place; status?: ReactNode; actions?: ReactNode }) {
  const summary = usePlaceSummary(place);
  return (
    <li aria-label={place.name} className="flex flex-col gap-3 border-b border-border py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1.5">
        <p className="font-medium">{place.name}</p>
        {place.area && <p className="text-xs text-muted-foreground">{place.area}</p>}
        {summary && <p className="line-clamp-1 text-sm text-muted-foreground">{summary}</p>}
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <Badge variant="secondary">{KIND_LABEL[place.kind]}</Badge>
          <Badge variant="outline">{place.indoor ? "실내" : "야외"}</Badge>
          <span>{place.distanceKm}km</span>
          {place.eventStart && place.eventEnd && (
            <span>
              {shortDate(place.eventStart)}–{shortDate(place.eventEnd)}
            </span>
          )}
          {status}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </li>
  );
}
