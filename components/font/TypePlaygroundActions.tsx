'use client';

import { Button } from '@/components/ui/Button';

export default function TypePlaygroundActions({
  onReset,
  onCopy,
}: {
  onReset: () => void;
  onCopy: () => void;
}) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
      <Button onClick={onReset} size="compact">
        Reset
      </Button>
      <Button onClick={onCopy} size="compact">
        Copy CSS
      </Button>
    </div>
  );
}
