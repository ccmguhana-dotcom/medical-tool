import { request } from '@/shared/api/http';
import { AUDIT_PAGE_SIZE, PLATFORM_SCOPE, auditPageSchema } from './schemas';

/**
 * PROPOSED: GET /audit?clinicId=&platformOnly=true&page=1&pageSize=10, newest first.
 * `clinic` is a stable clinic id, "" for everything, or "platform" for entries without a clinic.
 */
export function fetchAudit(params: { clinic: string; page: number; pageSize?: number }, signal?: AbortSignal) {
  return request('/audit', auditPageSchema, {
    query: {
      clinicId: params.clinic && params.clinic !== PLATFORM_SCOPE ? params.clinic : undefined,
      platformOnly: params.clinic === PLATFORM_SCOPE ? 'true' : undefined,
      page: params.page,
      pageSize: params.pageSize ?? AUDIT_PAGE_SIZE,
    },
    signal,
  });
}
