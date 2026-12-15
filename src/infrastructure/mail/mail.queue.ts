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

export type VerificationEmailJobData = {
  email: string;
  verificationCode: string;
};
