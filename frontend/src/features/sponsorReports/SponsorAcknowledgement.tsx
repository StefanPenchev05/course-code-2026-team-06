import { useEffect, useState } from 'react';
import { sponsorsApi } from './api';
import { acknowledgement } from './rules';

/**
 * Plain-text thanks to the active sponsors at the bottom of every page (FR22, D18).
 * No logo, no link and no tracking. Nothing is shown without sponsors or when the list can't be loaded.
 */
export function SponsorAcknowledgement() {
  const [text, setText] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    sponsorsApi.names(controller.signal).then(
      (names) => {
        const thanks = acknowledgement(names);
        if (thanks) setText(thanks);
      },
      () => undefined, // The thanks are optional; a failure leaves the page as it is.
    );
    return () => controller.abort();
  }, []);

  if (!text) return null;
  return (
    <footer className="app-footer">
      <p>{text}</p>
    </footer>
  );
}
