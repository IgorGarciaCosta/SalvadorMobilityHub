import { useState } from "react";
import { networkStatus } from "../features/bikes/networkStatus";
import { useBikeDashboard } from "./useBikeDashboard";
import { Topbar, NetworkOverview, Footer } from "./NetworkOverview";
import { Workspace, type View } from "./Workspace";

export default function App() {
  const dashboard = useBikeDashboard();
  const [requestedView, setRequestedView] = useState<View>("stations");
  const [expanded, setExpanded] = useState(false);
  function showStations() {
    setRequestedView("stations");
    setExpanded(true);
  }
  return (
    <div className="app-shell">
      <Topbar
        term={dashboard.term}
        onSearch={term => { dashboard.setTerm(term); showStations(); }}
        locating={dashboard.geolocation.status === "loading"}
        onLocate={() => { showStations(); dashboard.geolocation.locate(); }}
        isFetching={dashboard.isFetching}
        onRefresh={() => void dashboard.refetch()}
      />
      <main>
        <NetworkOverview
          data={dashboard.data}
          status={networkStatus(dashboard.data, dashboard.isError)}
          pending={dashboard.isPending}
          isError={dashboard.isError}
        />
        <Workspace dashboard={dashboard} requestedView={requestedView} setRequestedView={setRequestedView}
          expanded={expanded} setExpanded={setExpanded} />
        <Footer />
      </main>
    </div>
  );
}
