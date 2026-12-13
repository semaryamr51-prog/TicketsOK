import { useEffect, useState } from 'react';

export function getHash() {
  return window.location.hash || '#/';
}

export function useHashRoute() {
  const [hash, setHash] = useState(getHash());
  useEffect(() => {
    const onChange = () => setHash(getHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash;
}

export function navigate(hash) {
  window.location.hash = hash;
}
