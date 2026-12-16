export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

export interface Pagination {
  page?: number;
  limit?: number;
}

export function pageBounds({
  page = 1,
  limit = DEFAULT_LIMIT,
}: Pagination = {}) {
  const offset = (page - 1) * limit;
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > MAX_LIMIT ||
    !Number.isSafeInteger(offset)
  ) {
    throw new RangeError('Invalid pagination parameters');
  }
  return { page, limit, offset };
}

export class Page<T> {
  readonly pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  constructor(
    readonly data: T[],
    total: number,
    { page, limit }: Required<Pagination>,
  ) {
    this.pagination = {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }
}
