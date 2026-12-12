import { Injectable } from '@nestjs/common';
import type {
  CallHandler,
  ExecutionContext,
  NestInterceptor,
} from '@nestjs/common';
import { map, type Observable } from 'rxjs';

/**
 * Interceptors allow you to execute additional logic before and after your controller handler runs.
 * They are particularly useful for response formatting, performance monitoring, caching and execution logging.
 * For example, just as your exception filter centralizes error responses, an interceptor can centralize successful responses.
 */

interface SuccessResponse<T> {
  success: true;
  data: T | null;
}

@Injectable()
export class ResponseInterceptor<T>
  implements NestInterceptor<T, SuccessResponse<T>>
{
  intercept(
    _context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<SuccessResponse<T>> {
    return next.handle().pipe(
      map((data) => ({
        success: true,
        data: data ?? null,
      })),
    );
  }
}
