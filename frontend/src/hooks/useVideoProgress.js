import { useEffect, useState } from 'react';
import api from '../services/api';

const POLL_INTERVAL_MS = 1000;

const STAGE_LABELS = {
  queued: 'Queued…',
  metadata: 'Reading metadata…',
  early_checks: 'Checking requirements…',
  frame_sampling: 'Sampling frames…',
  fast_checks: 'Analyzing quality…',
  ai_review: 'Running AI review…',
  saving: 'Saving results…',
  completed: 'Completed',
  failed: 'Failed',
};

/**
 * Polls the live pipeline stage for a processing video (Uploading → Metadata
 * → Frame Sampling → AI Review → Completed) so the contributor sees real
 * progress instead of a bare spinner. Stops automatically once the video
 * leaves the queued/processing state.
 */
export default function useVideoProgress(videoId, active) {
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    if (!active || !videoId) {
      setProgress(null);
      return undefined;
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const { data } = await api.get(`/contributor/videos/${videoId}/progress`);
        if (!cancelled) setProgress(data);
      } catch {
        // Transient — keep showing the last known stage until the next tick.
      }
    };

    poll();
    const interval = window.setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [videoId, active]);

  return {
    stage: progress?.stage ?? null,
    percent: progress?.percent ?? null,
    label: STAGE_LABELS[progress?.stage] || 'Processing video…',
  };
}
