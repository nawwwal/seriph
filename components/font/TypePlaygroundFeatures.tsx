'use client';

import { ToggleChip } from '@/components/ui/ToggleChip';
import { groupOpenTypeFeatures, isOpenTypeFeatureEnabled } from './openTypeFeatures';

interface TypePlaygroundFeaturesProps {
  openTypeFeatures?: string[];
  featureValues: Record<string, boolean>;
  onToggleFeature: (tag: string, enabled: boolean) => void;
}

export default function TypePlaygroundFeatures({
  openTypeFeatures,
  featureValues,
  onToggleFeature,
}: TypePlaygroundFeaturesProps) {
  const groups = groupOpenTypeFeatures(openTypeFeatures);
  if (groups.length === 0) return null;

  return (
    <div className="mt-6 rule-t pt-5" role="region" aria-label="OpenType features">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {groups.map(({ group, features }) => (
          <div key={group} className="flex min-w-0 flex-col gap-2">
            <h3 className="text-xs font-extrabold uppercase opacity-70">{group}</h3>
            <div className="flex flex-wrap gap-1.5">
              {features.map((feature) => (
                <ToggleChip
                  key={feature.tag}
                  pressed={isOpenTypeFeatureEnabled(feature, featureValues)}
                  onPressedChange={(pressed) => onToggleFeature(feature.tag, pressed)}
                  size="filterTiny"
                  className="gap-1.5"
                >
                  <span>{feature.label}</span>
                  <span className="font-mono text-[10px] lowercase opacity-60">{feature.tag}</span>
                </ToggleChip>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
