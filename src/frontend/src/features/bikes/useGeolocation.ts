import { useEffect, useRef, useState } from "react";
import type { UserLocation } from "./proximity";

type LocationState = {
  location: UserLocation | null;
  status: "idle" | "loading" | "ready" | "error";
  message: string;
};

const initial: LocationState = {
  location: null,
  status: "idle",
  message: "",
};

export function useGeolocation() {
  const [state, setState] = useState<LocationState>(initial);
  const requestId = useRef(0);

  // Ignore callbacks from requests cleared, superseded or unmounted.
  useEffect(() => () => { requestId.current++; }, []);

  function locate() {
    const id = ++requestId.current;
    if (!navigator.geolocation || !window.isSecureContext) {
      setState({
        location: null,
        status: "error",
        message: "Localização indisponível neste navegador. Use HTTPS ou localhost.",
      });
      return;
    }
    setState((current) => ({ ...current, status: "loading", message: "" }));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (id !== requestId.current) return;
        setState({
          location: {
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: coords.accuracy,
          },
          status: "ready",
          message: "",
        });
      },
      (error) => {
        if (id !== requestId.current) return;
        const message =
          error.code === 1
            ? "Permissão negada. Habilite sua localização nas configurações do navegador."
            : error.code === 3
              ? "Tempo limite excedido. Tente novamente."
              : "Não foi possível obter sua localização. Tente novamente.";
        setState((current) => ({
          location: error.code === 1 ? null : current.location,
          status: "error",
          message,
        }));
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 30_000 },
    );
  }

  function clear() {
    requestId.current++;
    setState(initial);
  }

  return { ...state, locate, clear };
}