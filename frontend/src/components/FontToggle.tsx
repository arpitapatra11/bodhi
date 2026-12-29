import { useEffect, useState } from 'react';

export default function FontToggle() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.font = on ? 'dyslexic' : '';
  }, [on]);
  return (
    <button type="button" aria-pressed={on} onClick={() => setOn(!on)}>
      Dyslexia font
    </button>
  );
}