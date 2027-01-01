import { test, expect } from "@playwright/test";

test("shows a responsive dashboard, filters stations and opens details", async ({
  page,
}) => {
  await page.route("**/api/v1/bikes/network", (route) =>
    route.fulfill({
      json: {
        stations: [
          {
            id: "1",
            name: "Parque Costa Azul",
            address: "Costa Azul",
            latitude: -12.99,
            longitude: -38.44,
            capacity: 11,
            bikes: 4,
            docks: 7,
            isInstalled: true,
            isRenting: true,
            isReturning: true,
            reportedAt: new Date().toISOString(),
            availability: "Available",
            isStale: false,
          },
          {
            id: "2",
            name: "Porto da Barra",
            address: "Barra",
            latitude: -13.0,
            longitude: -38.53,
            capacity: 12,
            bikes: 0,
            docks: 12,
            isInstalled: true,
            isRenting: true,
            isReturning: true,
            reportedAt: new Date().toISOString(),
            availability: "Empty",
            isStale: false,
          },
        ],
        summary: {
          stations: 2,
          operationalStations: 2,
          bikes: 4,
          docks: 19,
          empty: 1,
          full: 0,
          staleStations: 0,
        },
        source: {
          lastSuccessAt: new Date().toISOString(),
          lastFeedUpdatedAt: new Date().toISOString(),
          lastAttemptAt: new Date().toISOString(),
          lastAttemptSucceeded: true,
        },
        isStale: false,
        generatedAt: new Date().toISOString(),
      },
    }),
  );
  await page.route("https://tile.openstreetmap.org/**", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAQAAAAEACAYAAABccqhmAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAMfSURBVHhe7dQxEQAgEMCw9y+UY8IC7FhohiwV0FlnX6Bp/gB0GACEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEPQpyN/Z2fRQjAAAAAElFTkSuQmCC",
        "base64",
      ),
    }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Explore Salvador de bike." }),
  ).toBeVisible();
  await expect(page.getByText("Dados ao vivo")).toBeVisible();
  await expect(page.locator(".map-host")).toBeVisible();
  const mapBox = await page.locator(".map-host").boundingBox();
  expect(mapBox?.height ?? 0).toBeGreaterThan(200);
  await expect(
    page.getByRole("button", { name: /Parque Costa Azul/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Retirar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /Porto da Barra/ }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: /Parque Costa Azul/ }).click();
  await expect(
    page.getByRole("article", { name: "Detalhes da estação" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Fechar detalhes" }).click();
  await page.getByRole("button", { name: "Todas", exact: true }).click();
  await page.getByRole("textbox", { name: "Buscar estações" }).fill("Porto");
  await expect(
    page.getByRole("button", { name: /Porto da Barra/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Parque Costa Azul/ }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
});

test("reports API failure rather than fake availability", async ({ page }) => {
  await page.route("**/api/v1/bikes/network", (route) =>
    route.fulfill({ status: 503 }),
  );
  await page.route("https://tile.openstreetmap.org/**", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAQAAAAEACAYAAABccqhmAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAMfSURBVHhe7dQxEQAgEMCw9y+UY8IC7FhohiwV0FlnX6Bp/gB0GACEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEPQpyN/Z2fRQjAAAAAElFTkSuQmCC",
        "base64",
      ),
    }),
  );
  await page.goto("/");
  await expect(page.getByText(/Não foi possível consultar a API/)).toBeVisible({
    timeout: 15000,
  });
  await expect(page.getByText("Dados ao vivo")).toHaveCount(0);
});
