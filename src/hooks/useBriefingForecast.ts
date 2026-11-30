import { useQuery } from '@tanstack/react-query';
import { BRIEFING_POINT, ForecastSpot, fetchBriefingForecast } from '@/lib/briefing';

/** Previsione a 12 ore per il punto indicato (default: San Martino). */
export function useBriefingForecast(spot: ForecastSpot = BRIEFING_POINT) {
  return useQuery({
    queryKey: ['briefing-forecast', spot.id, spot.lat, spot.lng, spot.elevation],
    queryFn: ({ signal }) => fetchBriefingForecast(spot, signal),
    refetchInterval: 30 * 60 * 1000,
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });
}
