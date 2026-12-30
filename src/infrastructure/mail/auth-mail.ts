import { renderMail } from './mail-template.js';

const ignore =
  'If you did not expect this invitation, you can safely ignore this email.';

export function verificationMail(code: string, minutes: number) {
  return renderMail({
    subject: 'Verify your email for Settlix',
    preview: `Your verification code is inside. It expires in ${minutes} minutes.`,
    label: 'Email verification',
    title: 'Verify your email address',
    paragraphs: [
      'Welcome to Settlix. Enter this code on the verification page to confirm your email and finish setting up your account.',
    ],
    secret: { label: 'Your verification code', value: code, size: 'code' },
    note: `This code expires in ${minutes} minutes. Never share it with anyone. If you did not create a Settlix account, you can safely ignore this email.`,
  });
}

export function passwordResetMail(app: 'merchant' | 'staff', token: string) {
  const account = app === 'staff' ? 'Settlix staff' : 'Settlix merchant';
  return renderMail({
    subject: `Reset your ${account} password`,
    preview: 'Use the token inside to choose a new password within 15 minutes.',
    label: 'Password reset',
    title: 'Reset your password',
    paragraphs: [
      `We received a request to reset the password for your ${account} account.`,
      'Copy this token into the reset password page, then choose a new password.',
    ],
    secret: { label: 'Your reset token', value: token, size: 'token' },
    note: 'This token expires in 15 minutes and can only be used once. Never share it with anyone. If you did not request a reset, ignore this email and your password will stay the same.',
  });
}

export function staffInviteMail(token: string) {
  return renderMail({
    subject: 'You have been invited to the Settlix team',
    preview: 'Accept your staff invitation within 24 hours.',
    label: 'Staff invitation',
    title: 'Join the Settlix team',
    paragraphs: [
      'You have been invited to the Settlix admin portal.',
      'Copy this token into the accept invitation page, then create your password.',
    ],
    secret: { label: 'Your invitation token', value: token, size: 'token' },
    note: 'This token expires in 24 hours and can only be used once. ' + ignore,
  });
}

export function merchantInviteMail(
  merchantName: string,
  role: string,
  token: string,
) {
  return renderMail({
    subject: 'You have been invited to a merchant account on Settlix',
    preview: 'Accept your invitation within 24 hours.',
    label: 'Merchant invitation',
    title: `Join ${merchantName} on Settlix`,
    paragraphs: [
      `You have been invited to join ${merchantName} on Settlix.`,
      'Already have an account? Sign in with this email address, then accept the invitation using the token below. New to Settlix? Use the token when you create your account with this email address.',
    ],
    details: [
      ['Merchant', merchantName],
      ['Your role', role],
    ],
    secret: { label: 'Your invitation token', value: token, size: 'token' },
    note: 'This token expires in 24 hours and can only be used once. ' + ignore,
  });
}
