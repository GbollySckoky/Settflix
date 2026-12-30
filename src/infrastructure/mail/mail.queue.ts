/**
 * A queue organises pending jobs and makes them available for processing, 
 * usually in the order they were added (FIFO), depending on the queue's configuration.
 * A queue holds jobs that need to be processed.
 * FIRST IN FIRST OUT
 * queue aligns upcoming tasks take for an instance a user make's
 * a request for a verification code queue put it in line for execution
 * 
 * - Queue = Where jobs wait.
- Worker = What processes the jobs.
- Redis = Where BullMQ stores queue data.
- BullMQ = The library coordinating the queue and workers.
* Application → Queue → Worker → Job execution.
 **/
export const SEND_VERIFICATION_EMAIL_JOB = 'send-verification-email';
export const MAIL_QUEUE = 'mail';
export const PAYMENT_MAIL = 'payment-email';
export const REFUND_MAIL = 'refund-email';
export const SETTLEMENT_MAIL = 'settlement-email';

export type VerificationEmailJobData = {
  email: string;
  verificationCode: string;
};

export type TransactionMailJob =
  | {
      kind: typeof PAYMENT_MAIL;
      merchantId: string;
      id: string;
      status: 'success' | 'failed';
    }
  | {
      kind: typeof REFUND_MAIL;
      merchantId: string;
      id: string;
      status: 'processed' | 'failed';
    }
  | {
      kind: typeof SETTLEMENT_MAIL;
      merchantId: string;
      id: string;
      status: 'pending' | 'reported_received' | 'discrepancy';
    };

export interface MailMessage {
  email: string;
  subject: string;
  text: string;
  html: string;
}
export const STAFF_INVITE = 'staff-invitation';
export type StaffInviteJob = { email: string; token: string; id: string };
export type MailJobData =
  StaffInviteJob | VerificationEmailJobData | TransactionMailJob;

// Keep user-supplied references on one line in plain-text messages.
export function mailLabel(value: string) {
  return value
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 128);
}
