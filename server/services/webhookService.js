import crypto from 'node:crypto';
import { WebhookSubscription } from '../models/index.js';

function isSafeWebhookUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (!['https:', 'http:'].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    // Block cloud metadata / loopback internal targets in outbound webhooks
    if (host === '169.254.169.254' || host === 'metadata.google.internal') return false;
    return true;
  } catch {
    return false;
  }
}

export async function dispatchWebhooks(eventName, payload = {}, ownerUserId = null) {
  try {
    const query = { isActive: true, events: eventName };
    if (ownerUserId) {
      query.userId = ownerUserId;
    }
    const subs = await WebhookSubscription.find(query).lean();
    if (!subs.length) return;

    const bodyStr = JSON.stringify({
      event: eventName,
      timestamp: new Date().toISOString(),
      data: payload,
    });

    await Promise.allSettled(
      subs.map(async (sub) => {
        if (!isSafeWebhookUrl(sub.url)) return;
        const signature = crypto
          .createHmac('sha256', sub.secret || '')
          .update(bodyStr)
          .digest('hex');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        try {
          const resp = await fetch(sub.url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-DTDC-Event': eventName,
              'X-DTDC-Signature': `sha256=${signature}`,
            },
            body: bodyStr,
            signal: controller.signal,
          });
          await WebhookSubscription.findByIdAndUpdate(sub._id, {
            $set: { lastTriggeredAt: new Date(), lastStatusCode: resp.status },
          });
        } catch {
          await WebhookSubscription.findByIdAndUpdate(sub._id, {
            $set: { lastTriggeredAt: new Date(), lastStatusCode: 0 },
          });
        } finally {
          clearTimeout(timer);
        }
      })
    );
  } catch (err) {
    console.warn('[Webhook Dispatch]', err?.message || err);
  }
}
