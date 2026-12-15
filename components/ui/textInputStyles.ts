import { cn } from '@/lib/utils/cn';

export type TextInputSize = 'confirm' | 'form' | 'navSearch' | 'search';

interface TextInputStyleOptions {
  className?: string;
  size?: TextInputSize;
}

const sizeClasses: Record<TextInputSize, string> = {
  confirm: 'mt-4 w-full rule rounded-[var(--radius)] bg-[var(--surface)] px-3 py-2 font-bold outline-none focus:border-[var(--ink)]',
  form: 'w-full rule rounded-[var(--radius)] bg-[var(--paper)] px-3 py-2 text-base outline-none focus:border-[var(--ink)]',
  navSearch: 'h-8 w-full rule rounded-[var(--radius)] bg-[var(--paper)] px-3 py-1 text-sm outline-none focus:border-[var(--ink)]',
  search: 'min-w-0 w-full flex-1 h-10 rule rounded-[var(--radius)] bg-[var(--paper)] px-4 py-2 text-base sm:text-sm outline-none focus:border-[var(--ink)]',
};

export function textInputClassName({ className, size = 'form' }: TextInputStyleOptions = {}): string {
  return cn(sizeClasses[size], className);
}
