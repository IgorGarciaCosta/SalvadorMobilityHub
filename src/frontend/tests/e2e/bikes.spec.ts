import { test, expect, type Page } from "@playwright/test";

async function mockNetwork(page: Page, minutesOld = 0, copies = 1) {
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
        ].flatMap(station => Array.from({ length: copies }, (_, index) => index === 0 ? station : { ...station, id: station.id + "-" + index, name: station.name + " " + index, latitude: station.latitude + index * .0001 })),
        summary: {
          stations: 2 * copies,
          operationalStations: 2 * copies,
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
  await openDrawer(page);
  await expect(
    page.getByRole("heading", { name: "Salvador Mobility" }),
  ).toBeVisible();
  await expect(page.getByText("Dados recentes", { exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Buscar estações" })).toHaveCount(1);
  await expect(page.getByRole("banner").getByRole("textbox", { name: "Buscar estações" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Atualizar", exact: true })).toHaveCount(1);
  await expect(page.locator(".network-kpi")).toHaveCount(0);
  await expect(page.locator(".header-search")).toHaveCSS("border-radius", "9999px");
  await expect(page.locator(" .map-tools .map-tool").first()).toHaveCSS("border-radius", "50%");
  await expect(page.locator(" .map-tools .map-tool").nth(1)).toHaveCSS("border-radius", "50%");
  await expect(page.locator("body")).toHaveCSS("background-image", /linear-gradient\((?:180deg,\s*)?rgb\(255, 254, 250\).*rgb\(220, 235, 225\)/);
  await expect(page.locator(".map-host")).toBeVisible();
  const mapBox = await page.locator(".map-host").boundingBox();
  expect(mapBox?.height ?? 0).toBeGreaterThan(200);
  await expect(
    page.getByRole("button", { name: /Parque Costa Azul/ }),
  ).toBeVisible();
  await expect(page.locator(".map-filter-row .filters button svg")).toHaveCount(4);
  await page.getByRole("button", { name: "Vaga livre", exact: true }).click();
  await expect(page.locator(".station-row")).toHaveCount(2);
  await page.getByRole("button", { name: "Indisponível", exact: true }).click();
  await expect(page.locator(".station-row")).toHaveCount(0);
  await page.getByRole("button", { name: "Com bicicleta", exact: true }).click();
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
  await openDrawer(page);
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
  await openDrawer(page);
  const rows = page.locator(".station-row");
  await expect(rows.first()).toContainText("Parque Costa Azul");
  await expect(page.getByText("Mais próxima")).toHaveCount(0);
  await page.getByRole("button", { name: "Minha localização" }).click();
  await expect(rows.first()).toContainText("Porto da Barra");
  await expect(rows.first()).toContainText("0 m");
  await expect(rows.first()).toContainText("Mais próxima");
  await expect(page.getByText("Você", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Com bicicleta", exact: true }).click();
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
  await openDrawer(page);
  await page.getByRole("button", { name: "Minha localização" }).click();
  await expect(page.getByText(/Permissão negada/)).toBeVisible();
  await expect(page.locator(".station-row")).toHaveCount(2);
});
test("keeps stale rental choices visible and labels last observations", async ({ page }) => {
  await mockNetwork(page, 8);
  await page.goto("/");
  await openDrawer(page);
  await expect(page.getByText("Última coleta", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Com bicicleta", exact: true }).click();
  await expect(page.getByText(/não são garantidas/)).toBeVisible();
  await expect(page.locator(".station-row")).toHaveCount(1);
  await expect(page.locator(".station-row").first()).toContainText("Dados desatualizados");
  await page.locator(".station-row").first().click();
  await expect(page.getByRole("article", { name: "Detalhes da estação" })).toContainText("Atualização:");
  await page.getByRole("tab", { name: "Estatísticas" }).click();
  await expect(page.locator(".network-kpi.green strong")).toHaveText("4");
  await expect(page.locator(".network-kpi.green small")).toContainText("última leitura");
});

test("identifies overdue collection", async ({ page }) => {
  await mockNetwork(page, 25);
  await page.goto("/");
  await openDrawer(page);
  await expect(page.getByText("Coleta atrasada", { exact: true })).toBeVisible();
  await expect(page.getByText(/fonte ou coleta está atrasada/)).toBeVisible();
  await expect(page.locator(".station-row")).toHaveCount(2);
});
async function mockHistory(page: Page, mode: "data" | "empty" | "error" = "data") {
  await page.route("**/api/v1/bikes/stations/*/history?*", route => {
    if (mode === "error") return route.fulfill({ status: 503 });
    const url = new URL(route.request().url());
    const from = url.searchParams.get("from")!;
    const to = url.searchParams.get("to")!;
    const intervalMinutes = Number(url.searchParams.get("intervalMinutes"));
    const step = intervalMinutes * 60_000;
    const start = Date.parse(from);
    const count = Math.ceil((Date.parse(to) - start) / step);
    const indexes = [Math.max(0, count - 8), Math.max(0, count - 7), count - 3, count - 1];
    const points = mode === "empty" ? [] : indexes.map((index, i) => ({
      bucketStart: new Date(start + index * step).toISOString(),
      averageBikes: 2 + i, averageDocks: 10 - i, samples: 2,
      minBikes: i, maxBikes: 4 + i, minDocks: 8 - i, maxDocks: 12 - i,
      emptySamples: i === 0 ? 1 : 0, fullSamples: 0,
    }));
    return route.fulfill({ json: {
      stationId: url.pathname.split("/").at(-2), from, to, intervalMinutes,
      points, expectedBuckets: count, observedBuckets: points.length, totalSamples: points.length * 2,
    } });
  });
}

test("opens station history, shows gaps, changes periods and adapts layout", async ({ page }, testInfo) => {
  await mockNetwork(page);
  await mockHistory(page);
  await page.goto("/");
  await openDrawer(page);
  await page.getByRole("button", { name: /Parque Costa Azul/ }).click();
  await page.getByRole("tab", { name: "Histórico" }).click();
  const history = page.getByRole("region", { name: "Histórico da estação" });
  await expect(history).toBeVisible();
  await expect(history.getByRole("heading")).toContainText("Parque Costa Azul");
  await expect(history.locator(".history-sampling")).toContainText("4/24 h com dados");
  await expect(history.locator(".history-sampling")).toContainText("Média por hora");
  await expect(history.getByText(/Lacunas = sem coleta/)).toBeVisible();
  await expect(history.locator(".recharts-surface").first()).toBeVisible();
  const box = await history.boundingBox();
  const map = await page.locator(".map-panel").boundingBox();
  expect(box && map).toBeTruthy();
  if (testInfo.project.name === "desktop") expect(box!.x).toBeGreaterThan(map!.x + map!.width - 1);
  else expect(box!.y).toBeGreaterThan(map!.y + map!.height - 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  if (process.env.DESIGN_SCREENSHOT_DIR) {
    await page.screenshot({ path: `${process.env.DESIGN_SCREENSHOT_DIR}/history-${testInfo.project.name}.png`, fullPage: true });
  }
  await history.getByText("Detalhes do histórico").focus();
  await history.getByText("Detalhes do histórico").press("Enter");
  await expect(history.getByText(/8 amostras coletadas/)).toBeVisible();
  await expect(history.locator(".recharts-bar-rectangle .recharts-rectangle")).toHaveCount(8);
  const rows = history.locator("tbody tr");
  await expect(rows).toHaveCount(24);
  await expect(rows.first()).toContainText("—");
  await history.getByRole("button", { name: "7 dias" }).focus();
  await history.getByRole("button", { name: "7 dias" }).press("Enter");
  await expect(history.locator(".history-sampling")).toContainText("4/168 h com dados");
  await history.getByRole("button", { name: "30 dias" }).click();
  await expect(history.locator(".history-sampling")).toContainText("4/30 dias com dados");
  await expect(history.locator(".history-sampling")).toContainText("Média por dia");
  await page.getByRole("tab", { name: /Estações/ }).click();
  await page.getByRole("button", { name: /Porto da Barra/ }).click();
  await page.getByRole("tab", { name: "Histórico" }).click();
  await expect(history.getByRole("heading")).toContainText("Porto da Barra");
});

test("handles empty history without drawing fake availability", async ({ page }) => {
  await mockNetwork(page);
  await mockHistory(page, "empty");
  await page.goto("/");
  await openDrawer(page);
  await page.getByRole("button", { name: /Porto da Barra/ }).click();
  await page.getByRole("tab", { name: "Histórico" }).click();
  await expect(page.getByText(/Ainda não há observações/)).toBeVisible();
  await expect(page.locator(".history-chart")).toHaveCount(0);
  await expect(page.locator(".history-sampling")).toContainText("0/24 h com dados");
});

test("history error does not break stations and map", async ({ page }) => {
  await mockNetwork(page);
  await mockHistory(page, "error");
  await page.goto("/");
  await openDrawer(page);
  await page.getByRole("button", { name: /Porto da Barra/ }).click();
  await page.getByRole("tab", { name: "Histórico" }).click();
  await expect(page.getByText(/Não foi possível carregar o histórico/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
  await expect(page.locator(".map-host")).toBeVisible();
  await page.getByRole("tab", { name: /Estações/ }).click();
  await expect(page.locator(".station-row")).toHaveCount(2);
});

async function openDrawer(page: Page) {
  const toggle = page.locator(".drawer-toggle");
  if (await toggle.isVisible() && await toggle.getAttribute("aria-expanded") === "false") await toggle.click();
}

test("selects a rendered map marker and preserves history across tabs", async ({ page }) => {
  await mockNetwork(page);
  await mockHistory(page);
  await page.goto("/");
  await page.getByRole("textbox", { name: "Buscar estações" }).fill("Parque");
  await page.getByRole("button", { name: "Enquadrar estações" }).click();
  const canvas = page.locator(".map-host canvas.maplibregl-canvas");
  await expect(canvas).toBeVisible();
  // A single mapped station fits to the canvas center.
  await page.waitForTimeout(550);
  const box = await canvas.boundingBox();
  expect(box).toBeTruthy();
  await canvas.click({ position: { x: box!.width / 2, y: box!.height / 2 } });
  await expect(page.getByRole("article", { name: "Detalhes da estação" })).toContainText("Parque Costa Azul");
  await page.getByRole("tab", { name: /Estações/ }).focus();
  await page.getByRole("tab", { name: /Estações/ }).press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Histórico" })).toHaveAttribute("aria-selected", "true");
  const history = page.getByRole("region", { name: "Histórico da estação" });
  await expect(history.getByRole("heading")).toContainText("Parque Costa Azul");
  await history.getByRole("button", { name: "7 dias" }).click();
  await expect(history.locator(".history-sampling")).toContainText("4/168 h com dados");
  await page.getByRole("tab", { name: "Histórico" }).press("Home");
  await expect(page.getByRole("article", { name: "Detalhes da estação" })).toBeVisible();
  await page.getByRole("button", { name: "Ver histórico" }).click();
  await expect(history.getByRole("button", { name: "7 dias" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("textbox", { name: "Buscar estações" }).fill("Porto");
  await expect(page.getByRole("tab", { name: /Estações/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "Histórico" })).toBeDisabled();
});

test("fits narrow mobile and exposes a collapsible accessible drawer", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await mockNetwork(page, 8);
  await page.goto("/");
  const toggle = page.locator(".drawer-toggle");
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".drawer-content")).toBeHidden();
  await expect(page.getByRole("button", { name: "Enquadrar estações" })).toBeVisible();
  const zoom = await page.locator(".maplibregl-ctrl-zoom-in").boundingBox();
  expect(zoom?.width ?? 0).toBeGreaterThanOrEqual(44);
  if (process.env.DESIGN_SCREENSHOT_DIR) {
    await page.screenshot({ path: `${process.env.DESIGN_SCREENSHOT_DIR}/narrow-stale-${testInfo.project.name}.png`, fullPage: true });
  }
  await toggle.focus();
  await toggle.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("button", { name: /Parque Costa Azul/ })).toBeVisible();
  await toggle.click();
  await expect(page.locator(".drawer-content")).toBeHidden();
  await expect(page.getByRole("button", { name: "Enquadrar estações" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
});

test("captures initial map-first layout and selected details", async ({ page }, testInfo) => {
  await mockNetwork(page);
  await page.goto("/");
  await expect(page.locator(".map-host")).toBeVisible();
  await expect(page.getByRole("button", { name: "Enquadrar estações" })).toBeVisible();
  const map = await page.locator(".map-panel").boundingBox();
  const panel = await page.locator(".stations-panel").boundingBox();
  expect(map && panel).toBeTruthy();
  if (testInfo.project.name === "desktop") expect(map!.width / (map!.width + panel!.width)).toBeGreaterThan(.6);
  else expect(panel!.y).toBeGreaterThan(map!.y + map!.height - 1);
  if (process.env.DESIGN_SCREENSHOT_DIR) {
    await page.screenshot({ path: `${process.env.DESIGN_SCREENSHOT_DIR}/initial-${testInfo.project.name}.png`, fullPage: true });
  }
  await openDrawer(page);
  await page.getByRole("button", { name: /Parque Costa Azul/ }).click();
  await expect(page.getByRole("article", { name: "Detalhes da estação" })).toBeVisible();
  if (process.env.DESIGN_SCREENSHOT_DIR) {
    await page.screenshot({ path: `${process.env.DESIGN_SCREENSHOT_DIR}/selected-${testInfo.project.name}.png`, fullPage: true });
  }
});

test("statistics is separate from home and shows real observation counts", async ({ page }) => {
  await mockNetwork(page);
  await page.goto("/");
  await expect(page.locator(".network-kpi")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Atualizar" })).toBeVisible();
  await page.getByRole("tab", { name: "Estatísticas" }).click();
  const statistics = page.getByRole("region", { name: "Estatísticas da rede" });
  await expect(statistics).toBeVisible();
  await expect(statistics.locator(".network-kpi.green strong")).toHaveText("4");
  await expect(statistics.locator(".network-kpi.blue strong")).toHaveText("19");
  await expect(statistics.getByText("Estado das estações")).toBeVisible();
  await expect(statistics.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("tab", { name: "Estatísticas" }).press("Home");
  await expect(page.getByRole("tab", { name: "Estações" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".network-kpi")).toHaveCount(0);
});

test("map legend expands, low-zoom groups can be opened", async ({ page }) => {
  await mockNetwork(page);
  await page.goto("/");
  const legend = page.getByRole("button", { name: "Legenda" });
  await expect(legend).toHaveAttribute("aria-expanded", "false");
  await legend.click();
  await expect(legend).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Desatualizada ou sem leitura")).toBeVisible();
  await legend.click();
  await expect(page.getByText("Desatualizada ou sem leitura")).toHaveCount(0);
  const zoomOut = page.locator(".maplibregl-ctrl-zoom-out");
  await expect(zoomOut).toBeVisible();
  for (let i = 0; i < 6; i++) {
    await zoomOut.click({ force: true });
    await page.waitForTimeout(350);
    if (await page.locator(".cluster-marker").count()) break;
  }
  const cluster = page.getByRole("button", { name: /Ampliar grupo de 2 estações/ });
  await expect(cluster).toBeVisible({ timeout: 8000 });
  await cluster.click();
  await expect(cluster).toHaveCount(0, { timeout: 8000 });
});

test("a full network list cannot expand the desktop map beyond the viewport", async ({ page }) => {
  await mockNetwork(page, 0, 35);
  await page.goto("/");
  await openDrawer(page);
  await expect(page.locator(".station-row")).toHaveCount(70);
  const map = await page.locator(".map-panel").boundingBox();
  expect(map).toBeTruthy();
  expect(map!.y + map!.height).toBeLessThanOrEqual((page.viewportSize()?.height ?? 900) + 10);
  expect(await page.locator(".station-list").evaluate(el => el.scrollHeight > el.clientHeight)).toBeTruthy();
  await page.locator(".station-row").first().click();
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= document.querySelector(".app-shell")!.getBoundingClientRect().height + 2)).toBeTruthy();
});
test("traffic is opt-in and requests only our proxy tiles", async ({ page }) => {
  await mockNetwork(page);
  let requests = 0;
  await page.route("**/api/v1/traffic/tiles/**", route => {
    requests++;
    expect(route.request().url()).not.toContain("key=");
    return route.fulfill({ contentType: "image/png", body: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAQAAAAEACAYAAABccqhmAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAMfSURBVHhe7dQxEQAgEMCw9y+UY8IC7FhohiwV0FlnX6Bp/gB0GACEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEGQCEPQpyN/Z2fRQjAAAAAElFTkSuQmCC", "base64",
    ) });
  });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Trânsito", exact: true });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  expect(requests).toBe(0);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => requests).toBeGreaterThan(0);
  await expect(page.getByLabel("Legenda de trânsito")).toBeVisible();
  await expect(page.getByText("Trânsito em tempo real")).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByLabel("Legenda de trânsito")).toHaveCount(0);
});

test("reports traffic provider errors without hiding the bike map", async ({ page }) => {
  await mockNetwork(page);
  await page.route("**/api/v1/traffic/tiles/**", route => route.fulfill({ status: 503 }));
  await page.goto("/");
  await page.getByRole("button", { name: "Trânsito", exact: true }).click();
  await expect(page.getByText("Trânsito temporariamente indisponível")).toBeVisible({ timeout: 15000 });
  await expect(page.locator(".map-host")).toBeVisible();
  await page.getByRole("button", { name: "Trânsito", exact: true }).click();
  await expect(page.getByLabel("Legenda de trânsito")).toHaveCount(0);
});

test("availability heatmap is opt-in and supports current and historical modes", async ({ page }) => {
  await mockNetwork(page);
  let historyRequests = 0;
  await page.route("**/api/v1/bikes/heatmap/history?*", route => {
    historyRequests++;
    const hour = new URL(route.request().url()).searchParams.get("hour")!;
    return route.fulfill({ json: { from: hour, to: new Date(Date.parse(hour) + 3600000).toISOString(),
      stations: historyRequests === 1 ? [{ stationId: "1", latitude: -12.99, longitude: -38.44,
        averageBikes: 3.5, averageDocks: 7.5, bikeSamples: 2, dockSamples: 2 }] : [] } });
  });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Mapa de calor", exact: true });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.click();
  const controls = page.getByRole("region", { name: "Mapa de calor da disponibilidade" });
  await expect(controls).toBeVisible();
  await expect(controls.getByRole("status")).toContainText("2 estações");
  expect(historyRequests).toBe(0);
  await controls.getByRole("button", { name: "Vagas", exact: true }).click();
  await expect(controls.getByRole("button", { name: "Vagas", exact: true })).toHaveAttribute("aria-pressed", "true");
  const hour = controls.getByRole("combobox");
  await hour.selectOption({ index: 1 });
  await expect(controls.getByRole("status")).toContainText("1 estação");
  await hour.selectOption({ index: 2 });
  await expect(controls.getByRole("status")).toContainText("Sem leituras válidas");
  await hour.selectOption("now");
  await expect(controls.getByRole("status")).toContainText("Disponibilidade atual");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await toggle.click();
  await expect(controls).toHaveCount(0);
  expect(errors).toEqual([]);
});
