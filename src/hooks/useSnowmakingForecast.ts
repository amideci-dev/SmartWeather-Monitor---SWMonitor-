import { useQuery } from '@tanstack/react-query';
import { ForecastPoint, fetchSnowmakingForecast } from '@/lib/snowmakingForecast';

export function useSnowmakingForecast(points: ForecastPoint[]) {
  const key = points.map((p) => p.id).join(',');
  return useQuery({
    queryKey: ['snowmaking-forecast', key],
    queryFn: ({ signal }) => fetchSnowmakingForecast(points, signal),
    enabled: points.length > 0,
    refetchInterval: 30 * 60 * 1000,
    staleTime: 15 * 60 * 1000,
    retry: 1,
  });
}
