import { useEffect } from 'react';

/** Sets the browser tab title for the current page, e.g. "Log in · FairShare". */
export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · FairShare` : 'FairShare';
  }, [title]);
}
