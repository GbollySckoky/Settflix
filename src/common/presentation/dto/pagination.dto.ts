import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { DEFAULT_LIMIT, MAX_LIMIT, type Pagination } from '../../pagination.js';

function parseInteger({ value }: { value: unknown }) {
  return typeof value === 'string' && /^\d+$/.test(value)
    ? Number(value)
    : value;
}

export class PaginationDto implements Pagination {
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: Math.floor(Number.MAX_SAFE_INTEGER / MAX_LIMIT),
    default: 1,
    description: 'Page number, starting at 1.',
  })
  @Transform(parseInteger)
  @IsInt()
  @Min(1)
  @Max(Math.floor(Number.MAX_SAFE_INTEGER / MAX_LIMIT))
  page = 1;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: MAX_LIMIT,
    default: DEFAULT_LIMIT,
    description: 'Maximum number of results per page.',
  })
  @Transform(parseInteger)
  @IsInt()
  @Min(1)
  @Max(MAX_LIMIT)
  limit = DEFAULT_LIMIT;
}
