import type { ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { ResponseInterceptor } from './response.interceptor.js';

describe('ResponseInterceptor', () => {
  const context = {} as ExecutionContext;
  const interceptor = new ResponseInterceptor();

  it.each([
    [{ id: 'user-1' }, { id: 'user-1' }],
    [false, false],
    [undefined, null],
  ])('wraps a successful result of %j', async (result, data) => {
    const response = interceptor.intercept(context, { handle: () => of(result) });

    await expect(lastValueFrom(response)).resolves.toEqual({ success: true, data });
  });

  it('propagates handler errors', async () => {
    const error = new Error('Handler failed');
    const response = interceptor.intercept(context, {
      handle: () => throwError(() => error),
    });

    await expect(lastValueFrom(response)).rejects.toBe(error);
  });
});
