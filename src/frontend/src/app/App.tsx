import { lazy, Suspense } from "react";
import { networkStatus } from "../features/bikes/networkStatus";
import { useBikeDashboard } from "./useBikeDashboard";
import { Topbar, NetworkOverview, Footer } from "./NetworkOverview";
import { StationPanel, MapPanel } from "./Workspace";

const StationHistoryPanel = lazy(() =>
  import("../features/bikes/StationHistoryPanel").then(module => ({ default: module.StationHistoryPanel })),
);

export default function App() {
  const dashboard = useBikeDashboard();
  return (
    <div className="app-shell">
      <Topbar status={networkStatus(dashboard.data, dashboard.isError)} pending={dashboard.isPending} />
      <main>
        <NetworkOverview
          data={dashboard.data}
          isError={dashboard.isError}
          isFetching={dashboard.isFetching}
          onRefresh={() => void dashboard.refetch()}
        />
        <section className={dashboard.selected ? "workspace with-history" : "workspace"} aria-label="Mapa e estações">
          <StationPanel dashboard={dashboard} />
          <MapPanel dashboard={dashboard} />
          {dashboard.selected && (
            <Suspense fallback={<div className="history-panel history-state" role="status">Carregando histórico...</div>}>
              <StationHistoryPanel key={dashboard.selected.id} station={dashboard.selected} />
            </Suspense>
          )}
        </section>
        <Footer />
      </main>
    </div>
  );
}
