"use client";

import "leaflet/dist/leaflet.css";

import { useEffect, useRef } from "react";
import type { CircleMarker, Map as LeafletMap } from "leaflet";

import type { Home } from "@/lib/weekend/types";

/** OpenStreetMap map where one click marks the home point. Leaflet loads only in the browser. */
export function HomeMap({ center, picked, onPick }: { center: Home; picked: Home | null; onPick: (point: Home) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const marker = useRef<CircleMarker | null>(null);
  const leaflet = useRef<typeof import("leaflet") | null>(null);
  const onPickRef = useRef(onPick);
  const pickedRef = useRef(picked);

  useEffect(() => {
    onPickRef.current = onPick;
    pickedRef.current = picked;
  });

  useEffect(() => {
    let disposed = false;
    import("leaflet").then((L) => {
      if (disposed || !container.current) return;
      leaflet.current = L;
      const m = L.map(container.current).setView([center.lat, center.lng], 12);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      m.on("click", (e) => onPickRef.current({ lat: e.latlng.lat, lng: e.latlng.lng }));
      map.current = m;
      drawMarker(pickedRef.current);
    });
    return () => {
      disposed = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
    // The map is created once; later center changes do not move it under the user's hand.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function drawMarker(point: Home | null) {
    const L = leaflet.current;
    const m = map.current;
    if (!L || !m) return;
    marker.current?.remove();
    marker.current = point
      ? L.circleMarker([point.lat, point.lng], { radius: 9, weight: 3, color: "#dc2626", fillOpacity: 0.6 }).addTo(m)
      : null;
  }

  useEffect(() => {
    drawMarker(picked);
  }, [picked]);

  return <div ref={container} className="h-72 w-full overflow-hidden rounded-md border" aria-label="집 위치를 고를 지도" role="application" />;
}
