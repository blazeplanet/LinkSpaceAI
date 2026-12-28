import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isPrivateIp, normalizeUrl, validateSafePublicUrl } from '../src/server/ssrf.ts';

describe('URL safety and normalization', () => {
  it('strips tracking parameters without dropping useful query values', () => {
    assert.equal(
      normalizeUrl('https://www.Example.com/docs/?utm_source=newsletter&id=42'),
      'https://example.com/docs?id=42'
    );
  });

  it('treats loopback and private addresses as unsafe', () => {
    assert.equal(isPrivateIp('127.0.0.1'), true);
    assert.equal(isPrivateIp('10.0.0.8'), true);
    assert.equal(isPrivateIp('192.168.1.20'), true);
    assert.equal(isPrivateIp('8.8.8.8'), false);
  });

  it('rejects localhost and credentialed URLs', async () => {
    await assert.rejects(() => validateSafePublicUrl('http://localhost:3000/admin'));
    await assert.rejects(() => validateSafePublicUrl('https://user:pass@example.com'));
    await assert.rejects(() => validateSafePublicUrl('file:///etc/passwd'));
  });
});
