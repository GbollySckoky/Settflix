// THIS COMPONENT IS NOT USED IN THE APPLICATION. IT IS ONLY FOR DEMONSTRATION PURPOSES. DO NOT USE IT IN PRODUCTION.
// This middleware is designed to log all database queries executed by Prisma.
//  It can be useful for debugging and monitoring purposes, but it may introduce performance overhead 
// if used in a production environment.
// IT IS A DATABASE QUERY LOGGER MIDDLEWARE. 
// IT IS NOT USED IN THE APPLICATION. DO NOT USE IT IN PRODUCTION.
// IT IS NOT AN HTTP REQUEST LOGGER MIDDLEWARE. 
// IT IS A DATABASE QUERY LOGGER MIDDLEWARE.
import { Logger } from '@nestjs/common';
import type { SqlMiddleware } from '@prisma/orm-postgres/family-runtime';

export function queryLogger(): SqlMiddleware {
  const logger = new Logger('DatabaseLatency');

  return {
    name: 'query-logger',
    familyId: 'sql',

    async activityEnded(activity, result) {
      if (result.kind !== 'statement') return;

      if (
        result.latencyMs >= Number(process.env.DB_LATENCY_THRESHOLD_MS ?? 200) ||
        process.env.DB_LATENCY_LOGS === 'true'
      ) {
        logger.log(
          JSON.stringify({
            event: 'database_latency',
            durationMs: result.latencyMs,
            outcome: result.outcome,
            source: result.source,
          }),
        );
      }
    },
  };
}