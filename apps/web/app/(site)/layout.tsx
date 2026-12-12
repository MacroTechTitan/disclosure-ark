import { SiteHeader } from '@/components/site-header';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="min-h-[70svh] px-6 py-14 md:px-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </>
  );
}
