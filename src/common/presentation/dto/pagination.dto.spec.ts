import { BadRequestException, type ExecutionContext } from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';
import { it, expect } from 'vitest';
import { CustomValidationPipe } from '../pipe/validation.pipe.js';
import { PaginationDto } from './pagination.dto.js';
import { Page, pageBounds } from '../../pagination.js';
import { ResponseInterceptor } from '../interceptor/response.interceptor.js';

function validate(query: Record<string, unknown>) {
  return new CustomValidationPipe().transform(query, {
    type: 'query',
    metatype: PaginationDto,
  });
}

it('defaults to 20 rows and converts query strings to one-based page bounds', async () => {
  expect(pageBounds(await validate({}))).toEqual({
    page: 1,
    limit: 20,
    offset: 0,
  });
  expect(pageBounds(await validate({ page: '3', limit: '10' }))).toEqual({
    page: 3,
    limit: 10,
    offset: 20,
  });
});

it.each([
  { page: '0' },
  { page: '2.5' },
  { page: '-1' },
  { limit: '101' },
  { limit: '0' },
  { page: 'oops' },
  { limit: ['1', '2'] },
  { page: '1e4' },
  { extra: 'x' },
])('rejects invalid query %o', async (query) => {
  await expect(validate(query)).rejects.toThrow(BadRequestException);
});

it('keeps the data array and adds pagination only to pages', async () => {
  const wrap = (value: unknown) =>
    firstValueFrom(
      new ResponseInterceptor().intercept({} as ExecutionContext, {
        handle: () => of(value),
      }),
    );
  expect(await wrap(new Page(['a'], 21, { page: 2, limit: 20 }))).toEqual({
    success: true,
    data: ['a'],
    pagination: { page: 2, limit: 20, total: 21, totalPages: 2 },
  });
  expect(await wrap({ id: 'a' })).toEqual({ success: true, data: { id: 'a' } });
});
