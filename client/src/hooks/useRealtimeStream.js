import { useEffect, useRef } from 'react';

export function useRealtimeStream({ trackingId = '', onEvent, enabled = true } = {}) {
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof EventSource === 'undefined') {
      return undefined;
    }

    const base = import.meta.env.VITE_API_BASE_URL || '/api';
    const qs = trackingId ? `?trackingId=${encodeURIComponent(trackingId)}` : '';
    const source = new EventSource(`${base}/realtime/stream${qs}`);

    const handleUpdate = (eventName) => (e) => {
      try {
        const data = JSON.parse(e.data || '{}');
        if (onEventRef.current) onEventRef.current(eventName, data);
      } catch {
        if (onEventRef.current) onEventRef.current(eventName, {});
      }
    };

    source.addEventListener('shipment_updated', handleUpdate('shipment_updated'));
    source.addEventListener('claim_updated', handleUpdate('claim_updated'));

    return () => {
      source.close();
    };
  }, [trackingId, enabled]);
}
