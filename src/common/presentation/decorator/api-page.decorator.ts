import { ApiOkResponse, type SchemaObject } from '@nestjs/swagger';

export function ApiPage(items: SchemaObject) {
  return ApiOkResponse({
    schema: {
      type: 'object',
      required: ['success', 'data', 'pagination'],
      properties: {
        success: { type: 'boolean', example: true },
        data: { type: 'array', items },
        pagination: {
          type: 'object',
          required: ['page', 'limit', 'total', 'totalPages'],
          properties: {
            page: { type: 'integer', example: 1 },
            limit: { type: 'integer', example: 20 },
            total: { type: 'integer', example: 32 },
            totalPages: { type: 'integer', example: 2 },
          },
        },
      },
    },
  });
}
