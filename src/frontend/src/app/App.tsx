import { networkStatus } from "../features/bikes/networkStatus";
import { useBikeDashboard } from "./useBikeDashboard";
import { Topbar, NetworkOverview, Footer } from "./NetworkOverview";
import { StationPanel, MapPanel } from "./Workspace";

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
        <section className="workspace" aria-label="Mapa e estações">
          <StationPanel dashboard={dashboard} />
          <MapPanel dashboard={dashboard} />
        </section>
        <Footer />
      </main>
    </div>
  );
}
