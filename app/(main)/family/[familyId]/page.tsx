'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type ChangeEvent, type ReactNode } from 'react';
import CharacterSetSection from '@/components/font/CharacterSetSection';
import FamilyDetailContent from '@/components/font/FamilyDetailContent';
import { FamilyDetailProvider, useFamilyDetailContext } from '@/components/font/FamilyDetailContext';
import FamilyHeaderActions from '@/components/font/FamilyHeaderActions';
import FamilyStatusStats from '@/components/font/FamilyStatusStats';
import DeleteFamiliesDialog from '@/components/home/DeleteFamiliesDialog';
import AppShell from '@/components/layout/AppShell';
import FontDetailLoader from '@/components/ui/FontDetailLoader';
import { buttonClassName } from '@/components/ui/buttonStyles';
import { hardDeleteFamilies } from '@/lib/api/familyMutations';
import { clearFamilyCacheForUser } from '@/lib/cache/familyCache';
import { clearFamilyDetailNegativeCacheForUser } from '@/lib/cache/familyDetailClient';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useUploads } from '@/lib/contexts/UploadContext';
import { useFamilyDetail } from '@/lib/hooks/useFamilyDetail';
import { clearShelfFamilyCache } from '@/lib/hooks/useInfiniteFamilies';
import { useRegisterFamilyFonts } from '@/lib/hooks/useRegisterFamilyFonts';
import { useSeriphWebMcp } from '@/lib/hooks/useSeriphWebMcp';
import { clearSearchIndexCache } from '@/lib/search/searchIndexCache';
import { toast } from '@/lib/ui/toast';
import { filesFromInput } from '@/utils/walkDirectoryEntries';

function ShellMessage({ children }: { children: ReactNode }) {
  return (
    <AppShell density="compact">
      <div className="flex h-full min-h-0 items-center justify-center overflow-auto p-8">
        <div className="max-w-lg rounded-[var(--radius)] rule p-10 text-center">{children}</div>
      </div>
    </AppShell>
  );
}

function LoadedFamilyDetailShell() {
  const { state, actions, meta } = useFamilyDetailContext();
  return (
    <>
      <AppShell
        density="compact"
        headerActions={<FamilyHeaderActions />}
        statusStrip={<FamilyStatusStats family={state.family} />}
      >
        <FamilyDetailContent
          family={state.family}
          isPreview={state.isPreview}
          testerRef={meta.testerRef}
        />
      </AppShell>
      {state.isDeleteOpen && (
        <DeleteFamiliesDialog
          count={1}
          familyNames={[state.family.name]}
          isDeleting={state.isDeleting}
          error={state.deleteError}
          onCancel={actions.cancelDelete}
          onConfirm={() => void actions.confirmDelete()}
        />
      )}
    </>
  );
}

export default function FamilyDetailPage() {
  const router = useRouter();
  const { familyId } = useParams<{ familyId: string }>();
  const { user, isLoading: authLoading } = useAuth();
  const { actions: uploadActions } = useUploads();
  const { kind, family, isLoading, error, isPreview, reload } = useFamilyDetail(familyId);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  useRegisterFamilyFonts(family || undefined);
  const getIdToken = useCallback(() => user!.getIdToken(), [user]);
  useSeriphWebMcp(user ? getIdToken : undefined, familyId);

  useEffect(() => {
    if (!user?.uid) return;
    return uploadActions.onCompleted(() => {
      clearFamilyDetailNegativeCacheForUser(user.uid);
      clearFamilyCacheForUser(user.uid);
      reload();
    });
  }, [uploadActions, user?.uid, reload]);

  const handleAddStyleFiles = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!user || files.length === 0) return;
    void uploadActions.upload(filesFromInput(files));
  }, [uploadActions, user]);

  const handleDeleteFamily = useCallback(async () => {
    if (!user || !family) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await hardDeleteFamilies({ getIdToken: () => user.getIdToken(), familyIds: [family.id] });
      clearFamilyCacheForUser(user.uid);
      clearFamilyDetailNegativeCacheForUser(user.uid);
      clearSearchIndexCache(user.uid);
      await clearShelfFamilyCache(user.uid);
      toast.success(`Deleted “${family.name}”`);
      router.replace('/');
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : 'Failed to delete family.');
      setIsDeleting(false);
    }
  }, [family, router, user]);

  if (isLoading) return <AppShell density="compact"><FontDetailLoader /></AppShell>;
  if (!user && !authLoading) {
    return (
      <ShellMessage>
        <p className="mb-4 text-xl">Sign in to view this family.</p>
        <Link href="/login" className={buttonClassName({ size: 'mdInline' })}>Sign in</Link>
      </ShellMessage>
    );
  }
  if (kind === 'not-found' || kind === 'load-error' || !family) {
    return (
      <ShellMessage>
        <p className="mb-4 text-xl">{error || 'Font family not found.'}</p>
        <Link href="/" scroll={false} className={buttonClassName({ size: 'mdInline' })}>← Back to Shelf</Link>
      </ShellMessage>
    );
  }

  return (
    <FamilyDetailProvider
      family={family}
      isPreview={isPreview}
      error={error}
      isDeleting={isDeleting}
      deleteError={deleteError}
      onRetryLoad={reload}
      onAddStyleFiles={handleAddStyleFiles}
      onDeleteFamily={handleDeleteFamily}
    >
      <LoadedFamilyDetailShell />
    </FamilyDetailProvider>
  );
}
