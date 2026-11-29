import { useQuery } from '@tanstack/react-query';
import { fetchOutlook24 } from '@/lib/extremeEvents';
import { nowRomeNaive } from '@/lib/localForecast';

export function useExtremeOutlook() {
  return useQuery({
    queryKey: ['extreme-outlook'],
    queryFn: ({ signal }) => fetchOutlook24(nowRomeNaive(), signal),
    refetchInterval: 30 * 60 * 1000,
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });
}
