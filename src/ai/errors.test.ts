import { describe, expect, it } from 'vitest';
import { APP_CHECK_DEV_MESSAGE, APP_CHECK_PROD_MESSAGE, appCheckMessage, cloudErrorKind, errorDetails } from './errors';

describe('App Check messages', () => {
  it('production never mentions debug tokens', () => {
    expect(appCheckMessage(false)).toBe(APP_CHECK_PROD_MESSAGE);
    expect(APP_CHECK_PROD_MESSAGE).toBe("The cloud coach couldn't verify this site (App Check). If you own this site, check that the reCAPTCHA key and the App Check registration match this domain.");
    expect(APP_CHECK_PROD_MESSAGE.toLowerCase()).not.toContain('debug');
  });
  it('development keeps the debug-token hint', () => {
    expect(appCheckMessage(true)).toBe(APP_CHECK_DEV_MESSAGE);
    expect(APP_CHECK_DEV_MESSAGE).toMatch(/debug token/i);
  });
  it('extracts SDK code and HTTP status without the message text', () => {
    expect(errorDetails({ code: 'appCheck/fetch-status-error', customData: { httpStatus: 400 }, message: 'x' })).toEqual({ code: 'appCheck/fetch-status-error', httpStatus: 400 });
    expect(errorDetails({ code: 'appCheck/initial-throttle', message: 'Requests throttled due to previous 400 error.' })).toEqual({ code: 'appCheck/initial-throttle', httpStatus: 400 });
    expect(errorDetails({ code: 'AI/fetch-error', customData: { status: 401 } })).toEqual({ code: 'AI/fetch-error', httpStatus: 401 });
    expect(cloudErrorKind({ code: 'appCheck/initial-throttle', message: '' })).toBe('app-check');
  });
});
