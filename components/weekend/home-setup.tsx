"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { Home } from "@/lib/weekend/types";

export function HomeSetup({ onSave }: { onSave: (home: Home) => void }) {
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  function saveCurrentLocation() {
    if (!("geolocation" in navigator)) {
      setError("이 브라우저에서는 위치를 가져올 수 없습니다. 위도와 경도를 직접 입력해 주세요.");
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
        setError("현재 위치를 가져오지 못했습니다. 위도와 경도를 직접 입력해 주세요.");
      },
      { timeout: 10000 }
    );
  }

  function saveManual(event: React.FormEvent) {
    event.preventDefault();
    const la = Number(lat);
    const ln = Number(lng);
    if (!lat || !lng || !Number.isFinite(la) || !Number.isFinite(ln) || Math.abs(la) > 90 || Math.abs(ln) > 180) {
      setError("위도와 경도를 숫자로 입력해 주세요. 예: 37.2636, 127.0286");
      return;
    }
    onSave({ lat: la, lng: ln });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>집 위치를 먼저 저장해 주세요</h2>
        </CardTitle>
        <CardDescription>집에서 직선거리 40km 안의 장소를 추천합니다. 위치는 이 브라우저에만 저장됩니다.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <Button size="lg" onClick={saveCurrentLocation} disabled={locating}>
          {locating ? "위치를 가져오는 중…" : "현재 위치를 집으로 저장"}
        </Button>
        <form onSubmit={saveManual}>
          <FieldGroup>
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel htmlFor="home-lat">위도</FieldLabel>
                <Input id="home-lat" inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="37.2636" />
              </Field>
              <Field>
                <FieldLabel htmlFor="home-lng">경도</FieldLabel>
                <Input id="home-lng" inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} placeholder="127.0286" />
              </Field>
            </div>
            {error && <FieldError>{error}</FieldError>}
            <Button type="submit" variant="outline">
              이 위치를 집으로 저장
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
