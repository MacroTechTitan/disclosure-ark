import { SiteHeader } from '@/components/site-header';
import { Sky } from '@/components/home/sky';
import { StaticStarfield } from '@/components/home/static-starfield';
import { Hero } from '@/components/home/hero';
import { Counters } from '@/components/home/counters';
import { WhatItIs } from '@/components/home/what-it-is';
import { Preservation } from '@/components/home/preservation';
import { FeaturedCollections } from '@/components/home/featured-collections';
import { CiteExample } from '@/components/home/cite-example';
import { Support } from '@/components/home/support';
import { getHomeStats } from '@/lib/stats';

/**
 * Homepage (SPEC §10): built as its own standalone route so the look can be reviewed
 * before the reading room lands. No third-party scripts, fonts or trackers.
 */
export default async function HomePage() {
  const stats = await getHomeStats();
  const today = new Date();
  return (
    <>
      <Sky count={stats.records}>
        <StaticStarfield className="absolute inset-0 size-full" />
      </Sky>
      <SiteHeader overlay />
      <main id="main" className="relative">
        <Hero count={stats.records} />
        <Counters stats={stats} thisYear={today.getUTCFullYear()} />
        <WhatItIs />
        <Preservation />
        <FeaturedCollections mock={stats.mock} />
        <CiteExample today={today} />
        <Support />
      </main>
    </>
  );
}
