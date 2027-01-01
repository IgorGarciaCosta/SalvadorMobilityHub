import { networkStatus } from "../features/bikes/networkStatus";
import { useBikeDashboard } from "./useBikeDashboard";
import { Topbar, NetworkOverview, Footer } from "./NetworkOverview";
import { Workspace } from "./Workspace";

export default function App() {
  const dashboard = useBikeDashboard();
  return (
    <div className="app-shell">
      <Topbar />
      <main>
        <NetworkOverview
          data={dashboard.data}
          status={networkStatus(dashboard.data, dashboard.isError)}
          pending={dashboard.isPending}
          isError={dashboard.isError}
          isFetching={dashboard.isFetching}
          onRefresh={() => void dashboard.refetch()}
        />
        <Workspace dashboard={dashboard} />
        <Footer />
      </main>
    </div>
  );
}
