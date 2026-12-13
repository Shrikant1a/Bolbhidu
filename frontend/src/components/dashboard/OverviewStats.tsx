'use client';

import React from 'react';
import { Film, Flame, Layers, Timer } from 'lucide-react';

interface OverviewStatsProps {
  totalProjects: number;
  activeJobs: number;
  totalExports: number;
  uploadedCount: number;
}

export function OverviewStats({
  totalProjects,
  activeJobs,
  totalExports,
  uploadedCount,
}: OverviewStatsProps) {
  const stats = [
    {
      label: 'Total Reels Created',
      value: String(totalProjects),
      delta: '+3 this week',
      icon: Film,
      accent: 'text-violet-400 bg-violet-500/10 border-violet-500/20',
    },
    {
      label: 'AI Pipeline Active',
      value: String(activeJobs),
      delta: 'Whisper + XTTS + FFmpeg',
      icon: Layers,
      accent: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
    },
    {
      label: 'Avg. Viral Hook Score',
      value: '91%',
      delta: '+6.4% vs last batch',
      icon: Flame,
      accent: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    },
    {
      label: 'Ready Exports & Assets',
      value: `${totalExports} / ${uploadedCount}`,
      delta: '1080×1920 9:16 HD',
      icon: Timer,
      accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    },
  ];

  return (
    <section aria-label="Dashboard Overview" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map((stat) => {
        const Icon = stat.icon;
        return (
          <div
            key={stat.label}
            className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-5 backdrop-blur-sm transition hover:border-zinc-700/80"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">
                {stat.label}
              </span>
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-xl border ${stat.accent}`}
              >
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-semibold tracking-tight text-white">
              {stat.value}
            </p>
            <p className="mt-1 text-xs text-zinc-500">{stat.delta}</p>
          </div>
        );
      })}
    </section>
  );
}
