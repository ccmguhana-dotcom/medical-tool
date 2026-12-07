import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/shared/api/queryKeys';
import { fetchAudit } from './api';

export const useAudit = (params: { clinic: string; page: number }) =>
  useQuery({ queryKey: queryKeys.audit.list(params), queryFn: ({ signal }) => fetchAudit(params, signal), placeholderData: keepPreviousData });

/** Latest entries for one clinic (clinic details, "Activity log"). */
export const useClinicAudit = (clinicId: string) =>
  useQuery({ queryKey: queryKeys.audit.forClinic(clinicId), queryFn: ({ signal }) => fetchAudit({ clinic: clinicId, page: 1, pageSize: 10 }, signal) });
