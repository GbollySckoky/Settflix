import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { spawn } from 'node:child_process';
import { isEmail } from 'class-validator';

@Injectable()
export class AccountMailer {
  async send(email: string, subject: string, body: string) {
    if (!isEmail(email) || /[\r\n]/.test(email + subject))
      throw new ServiceUnavailableException('Invalid mail address');
    // Submit to the host mail queue. No shell, command-line recipients or token logging.
    const delivered = await new Promise<boolean>((resolve) => {
      const mail = spawn('/usr/sbin/sendmail', ['-i', '-t'], {
        stdio: ['pipe', 'ignore', 'ignore'],
        timeout: 15000,
      });
      mail.on('error', () => resolve(false));
      mail.stdin.on('error', () => resolve(false));
      mail.on('close', (code) => resolve(code === 0));
      mail.stdin.end(
        [
          'To: ' + email,
          'Subject: ' + subject,
          'Content-Type: text/plain; charset=UTF-8',
          '',
          body,
          '',
        ].join('\n'),
      );
    });
    if (!delivered)
      throw new ServiceUnavailableException('Mail queue unavailable');
  }
}
