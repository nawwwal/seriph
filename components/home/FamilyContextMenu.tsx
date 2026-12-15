'use client';

import Link from 'next/link';
import { CheckSquare, ExternalLink, Trash2 } from 'lucide-react';
import { Menu, MenuContent, MenuItem } from '@/components/ui/Menu';
import { buttonClassName } from '@/components/ui/buttonStyles';

interface FamilyContextMenuProps {
  familyId: string;
  x: number;
  y: number;
  isSelectionMode?: boolean;
  isSelected?: boolean;
  selectedIds?: string[];
  onSelect: (familyId: string) => void;
  onDelete: (familyIds: string[]) => void;
  onClose: () => void;
}

export default function FamilyContextMenu({
  familyId,
  x,
  y,
  isSelectionMode = false,
  isSelected = false,
  selectedIds = [],
  onSelect,
  onDelete,
  onClose,
}: FamilyContextMenuProps) {
  const deleteTargets = isSelected && selectedIds.length > 1 ? selectedIds : [familyId];
  const itemClass = buttonClassName({ size: 'menuItem', tone: 'plain' });

  return (
    <Menu
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <MenuContent
        anchor={{ x, y }}
        side="bottom"
        align="start"
        className="min-w-44 p-1"
      >
        <MenuItem
          value="open"
          render={<Link href={`/family/${familyId}`} />}
          className={itemClass}
          onSelect={onClose}
        >
          <ExternalLink size={14} aria-hidden="true" />
          Open
        </MenuItem>
        <MenuItem
          value="select"
          className={itemClass}
          onSelect={() => {
            onSelect(familyId);
            onClose();
          }}
        >
          <CheckSquare size={14} aria-hidden="true" />
          {isSelectionMode && isSelected ? 'Deselect' : 'Select'}
        </MenuItem>
        <MenuItem
          value="delete"
          destructive
          className={buttonClassName({ size: 'menuItem', tone: 'danger' })}
          onSelect={() => {
            onDelete(deleteTargets);
            onClose();
          }}
        >
          <Trash2 size={14} aria-hidden="true" />
          {deleteTargets.length > 1 ? `Delete (${deleteTargets.length})` : 'Delete'}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
