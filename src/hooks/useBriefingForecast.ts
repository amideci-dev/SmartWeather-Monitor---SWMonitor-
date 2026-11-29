import { useQuery } from '@tanstack/react-query';
import { fetchBriefingForecast } from '@/lib/briefing';

export function useBriefingForecast() {
  return useQuery({
    queryKey: ['briefing-forecast'],
    queryFn: ({ signal }) => fetchBriefingForecast(signal),
    refetchInterval: 30 * 60 * 1000,
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });
}
