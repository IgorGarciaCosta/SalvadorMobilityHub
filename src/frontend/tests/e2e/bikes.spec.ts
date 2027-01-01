import { test, expect, type Page } from "@playwright/test";

async function mockNetwork(page: Page, minutesOld = 0) {
  const observed = new Date(Date.now() - minutesOld * 60_000).toISOString();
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
            reportedAt: observed,
            availability: "Available",
            isStale: minutesOld > 5,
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
            reportedAt: observed,
            availability: "Empty",
            isStale: minutesOld > 5,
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
          lastSuccessAt: observed,
          lastFeedUpdatedAt: observed,
          lastAttemptAt: observed,
          lastAttemptSucceeded: true,
        },
        isStale: minutesOld > 5,
        generatedAt: observed,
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
}

test("shows a responsive dashboard, filters stations and opens details", async ({ page }) => {
  await mockNetwork(page);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Explore Salvador de bike." }),
  ).toBeVisible();
  await expect(page.getByText("Dados recentes", { exact: true })).toBeVisible();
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
  await expect(page.getByText("Dados recentes", { exact: true })).toHaveCount(0);
});

test("locates the user, sorts by distance, respects rental filters and clears", async ({ page, context }) => {
  await mockNetwork(page);
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: -13, longitude: -38.53, accuracy: 15 });
  await page.goto("/");
  const rows = page.locator(".station-row");
  await expect(rows.first()).toContainText("Parque Costa Azul");
  await expect(page.getByText("Mais próxima")).toHaveCount(0);
  await page.getByRole("button", { name: "Minha localização" }).click();
  await expect(rows.first()).toContainText("Porto da Barra");
  await expect(rows.first()).toContainText("0 m");
  await expect(rows.first()).toContainText("Mais próxima");
  await expect(page.getByText("Você", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Retirar", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Parque Costa Azul");
  await expect(rows.first()).toContainText("Mais próxima");
  await page.getByRole("button", { name: "Todas", exact: true }).click();
  await page.getByRole("button", { name: "Limpar", exact: true }).click();
  await expect(rows.first()).toContainText("Parque Costa Azul");
  await expect(page.getByText("Mais próxima")).toHaveCount(0);
  await expect(page.getByText("Você", { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
});

test("handles geolocation denied without disrupting the station list", async ({ page }) => {
  await mockNetwork(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator.geolocation, "getCurrentPosition", {
      value: (_success: PositionCallback, error: PositionErrorCallback) =>
        error({ code: 1, message: "Denied" } as GeolocationPositionError),
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Minha localização" }).click();
  await expect(page.getByText(/Permissão negada/)).toBeVisible();
  await expect(page.locator(".station-row")).toHaveCount(2);
});
test("keeps stale rental choices visible and labels last observations", async ({ page }) => {
  await mockNetwork(page, 8);
  await page.goto("/");
  await expect(page.getByText("Última coleta", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Retirar", exact: true }).click();
  await expect(page.getByText(/não são garantidas/)).toBeVisible();
  await expect(page.locator(".station-row")).toHaveCount(1);
  await expect(page.locator(".station-row").first()).toContainText("Dados desatualizados");
  await expect(page.locator(".station-row").first()).toContainText("Última leitura:");
  await expect(page.locator(".metric.green strong")).toHaveText("4");
  await expect(page.locator(".metric.green small")).toContainText("Últimas leituras");
});

test("identifies overdue collection", async ({ page }) => {
  await mockNetwork(page, 25);
  await page.goto("/");
  await expect(page.getByText("Coleta atrasada", { exact: true })).toBeVisible();
  await expect(page.getByText(/fonte ou coleta está atrasada/)).toBeVisible();
  await expect(page.locator(".station-row")).toHaveCount(2);
});