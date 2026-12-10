import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import Home from "@/app/page";

test("홈 화면은 주말 어디가 앱을 보여주고, 집 위치가 없으면 저장 안내부터 보여준다", async () => {
  localStorage.clear();
  render(await Home({ searchParams: Promise.resolve({}) } as PageProps<"/">));

  expect(await screen.findByRole("heading", { level: 1, name: "주말 어디가" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "집 위치를 먼저 저장해 주세요" })).toBeInTheDocument();
});
