import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { db } from '../prisma/db.js';


@Injectable()
export class PrismaService 
    implements OnModuleInit, OnModuleDestroy 
{
    private readonly logger = new Logger(PrismaService.name);
    readonly db = db;

    async onModuleInit() {
        try {
        await this.db.connect();
        this.logger.log('Database connected successfully');
        } catch (error) {
        this.logger.error('Database connection failed', error);
        throw error;
        }
    }

    async onModuleDestroy() {
        try {
            await this.db.close();
            this.logger.log('Database connection closed successfully');
        } catch (error) {
            this.logger.error('Error closing database connection', error);
            throw error;
        }
    }
}