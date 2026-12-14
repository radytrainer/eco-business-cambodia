import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { map, Observable } from 'rxjs';

export const PAGED = Symbol('paged');
export interface PagedResult<T> {
  [PAGED]: true;
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export function paged<T>(items: T[], page: number, pageSize: number, total: number): PagedResult<T> {
  return { [PAGED]: true, items, page, pageSize, total };
}

/** Wraps every successful response as { success: true, data, meta? }. */
@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((value) => {
        if (value && typeof value === 'object' && PAGED in value) {
          const p = value as PagedResult<unknown>;
          return {
            success: true,
            data: p.items,
            meta: { page: p.page, pageSize: p.pageSize, total: p.total, totalPages: Math.max(1, Math.ceil(p.total / p.pageSize)) },
          };
        }
        return { success: true, data: value ?? null };
      }),
    );
  }
}
