export enum PaymentAttemptStatus {
    INITIATED = 'created',
    PENDING   = 'pending',
    PROCESSING = 'processing',
    SUCCESS ='success',
    FAILED = 'failed',
    CANCELLED = 'cancelled',
    EXPIRED = 'expired',
    REVERSED = 'reversed',
}