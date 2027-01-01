import { Ban, LayoutGrid } from "lucide-react";
import type { StationFilter } from "./availability";

function BicycleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="5.5" cy="17.5" r="3.5" />
      <circle cx="18.5" cy="17.5" r="3.5" />
      <path d="m5.5 17.5 5-8 4 8h-9m9 0 4-8m-2.5 0h3.5M9 9.5H7m3.5 0-1-2h-2.5" />
    </svg>
  );
}

function FreeDockIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 20h18M5 20v-7a2 2 0 0 1 4 0v7m6 0v-7a2 2 0 0 1 4 0v7M9 6l2 2 4-4" />
    </svg>
  );
}

export function StationFilterIcon({ filter }: { filter: StationFilter }) {
  switch (filter) {
    case "all": return <LayoutGrid strokeWidth={1.8} aria-hidden />;
    case "rent": return <BicycleIcon />;
    case "return": return <FreeDockIcon />;
    case "unavailable": return <Ban strokeWidth={1.8} aria-hidden />;
  }
}
