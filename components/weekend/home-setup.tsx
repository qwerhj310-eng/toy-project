"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError } from "@/components/ui/field";
import { HomeMap } from "@/components/weekend/home-map";
import type { Home } from "@/lib/weekend/types";

// Seoul City Hall, used when no home has been saved yet.
const DEFAULT_CENTER: Home = { lat: 37.5665, lng: 126.978 };

export function HomeSetup({
  initial,
  onSave,
  onCancel,
}: {
  initial?: Home | null;
  onSave: (home: Home) => void;
  onCancel?: () => void;
}) {
  const [picked, setPicked] = useState<Home | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  function saveCurrentLocation() {
    if (!("geolocation" in navigator)) {
      setError("이 브라우저에서는 위치를 가져올 수 없습니다. 지도에서 집을 찍어 주세요.");
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onSave({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setLocating(false);
        setError("현재 위치를 가져오지 못했습니다. 지도에서 집을 찍어 주세요.");
      },
      { timeout: 10000 }
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{initial ? "집 위치를 바꿔 주세요" : "집 위치를 먼저 저장해 주세요"}</h2>
        </CardTitle>
        <CardDescription>집에서 직선거리 40km 안의 장소를 추천합니다. 위치는 이 브라우저에만 저장됩니다.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Button size="lg" onClick={saveCurrentLocation} disabled={locating}>
          {locating ? "위치를 가져오는 중…" : "현재 위치를 집으로 저장"}
        </Button>
        <p className="text-sm text-muted-foreground">또는 지도에서 집을 눌러 표시하세요.</p>
        <HomeMap center={initial ?? DEFAULT_CENTER} picked={picked} onPick={setPicked} />
        {error && <FieldError>{error}</FieldError>}
        <div className="flex gap-2">
          <Button className="flex-1" variant="outline" disabled={!picked} onClick={() => picked && onSave(picked)}>
            이 위치를 집으로 저장
          </Button>
          {onCancel && (
            <Button variant="ghost" onClick={onCancel}>
              취소
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
