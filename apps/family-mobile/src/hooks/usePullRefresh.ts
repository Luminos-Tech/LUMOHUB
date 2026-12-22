import { useCallback, useState } from "react";
import { useFamilyStore } from "@/stores/family-store";
import { reconnectMobileSocket } from "@/stores/mobile-session-store";

export function usePullRefresh() {
  const bootstrap = useFamilyStore((s) => s.bootstrap);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      reconnectMobileSocket();
      await bootstrap();
    } finally {
      setRefreshing(false);
    }
  }, [bootstrap]);

  return { refreshing, onRefresh };
}
