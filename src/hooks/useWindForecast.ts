import { useQuery } from '@tanstack/react-query';
import { ForecastPoint } from '@/lib/snowmakingForecast';
import { fetchWindForecast } from '@/lib/windForecast';

export function useWindForecast(points: ForecastPoint[]) {
  const key = points.map((p) => `${p.id}:${p.lat}:${p.lng}:${p.elevation}`).join(',');
  return useQuery({
    queryKey: ['wind-forecast', key],
    queryFn: ({ signal }) => fetchWindForecast(points, signal),
    enabled: points.length > 0,
    refetchInterval: 30 * 60 * 1000,
    staleTime: 15 * 60 * 1000,
    retry: 1,
  });
}
