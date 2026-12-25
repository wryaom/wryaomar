import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import { TrendingDown, TrendingUp } from 'lucide-react';

export interface KpiSparkCardProps {
  title: string;
  value: string;
  comparison: string;
  changePct: number;
  tone: 'indigo' | 'emerald' | 'amber' | 'rose' | 'teal';
  sparkData: number[];
}

const TONE_STYLES = {
  indigo: {
    stroke: '#2563EB',
    fillStart: 'rgba(37, 99, 235, 0.22)',
    fillEnd: 'rgba(37, 99, 235, 0.01)',
    positiveText: 'text-[#1D4ED8] dark:text-[#60A5FA]',
    negativeText: 'text-[#DC2626] dark:text-[#F87171]',
  },
  emerald: {
    stroke: '#059669',
    fillStart: 'rgba(5, 150, 105, 0.22)',
    fillEnd: 'rgba(5, 150, 105, 0.01)',
    positiveText: 'text-[#059669] dark:text-[#34D399]',
    negativeText: 'text-[#DC2626] dark:text-[#F87171]',
  },
  amber: {
    stroke: '#D97706',
    fillStart: 'rgba(217, 119, 6, 0.22)',
    fillEnd: 'rgba(217, 119, 6, 0.01)',
    positiveText: 'text-[#B45309] dark:text-[#FBBF24]',
    negativeText: 'text-[#DC2626] dark:text-[#F87171]',
  },
  rose: {
    stroke: '#DC2626',
    fillStart: 'rgba(220, 38, 38, 0.20)',
    fillEnd: 'rgba(220, 38, 38, 0.01)',
    positiveText: 'text-[#DC2626] dark:text-[#F87171]',
    negativeText: 'text-[#059669] dark:text-[#34D399]',
  },
  teal: {
    stroke: '#0D9488',
    fillStart: 'rgba(13, 148, 136, 0.22)',
    fillEnd: 'rgba(13, 148, 136, 0.01)',
    positiveText: 'text-[#0F766E] dark:text-[#2DD4BF]',
    negativeText: 'text-[#DC2626] dark:text-[#F87171]',
  },
};

export function KpiSparkCard({
  title,
  value,
  comparison,
  changePct,
  tone,
  sparkData,
}: KpiSparkCardProps) {
  const styles = TONE_STYLES[tone];
  const isZero = changePct === 0;
  const isUp = changePct > 0;
  const gradientId = `spark-${tone}-${title.replace(/\s+/g, '')}`;
  const chartData = sparkData.map((v, i) => ({ i, v }));

  return (
    <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#E5E8EE] dark:border-[#303030] p-5 pb-0 flex flex-col justify-between min-h-[154px] transition-colors hover:border-[#CBD5E1] dark:hover:border-[#404040]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-[#475569] dark:text-[#A1A1AA] truncate">
            {title}
          </p>
          <p className="mt-1.5 text-[24px] font-bold tracking-tight text-[#0F172A] dark:text-[#F4F4F5] font-num text-right leading-tight">
            {value}
          </p>
          <p className="mt-1 text-[12px] text-[#64748B] dark:text-[#8E8E93] truncate">
            {comparison}
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1 text-[12px] font-semibold font-num whitespace-nowrap shrink-0 pt-0.5 ${
            isZero
              ? 'text-[#64748B] dark:text-[#71717A]'
              : isUp
                ? styles.positiveText
                : styles.negativeText
          }`}
          aria-label={isZero ? '0%' : isUp ? `زیادبوون ${Math.abs(changePct)}%` : `کەمبوون ${Math.abs(changePct)}%`}
        >
          {!isZero && (isUp ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />)}
          {Math.abs(changePct).toFixed(1)}%
        </span>
      </div>

      <div className="h-[52px] -mx-5 mt-2 pointer-events-none" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={52} initialDimension={{ width: 260, height: 52 }}>
          <AreaChart data={chartData} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={styles.fillStart} />
                <stop offset="100%" stopColor={styles.fillEnd} />
              </linearGradient>
            </defs>
            <Area
              type="monotone"
              dataKey="v"
              stroke={styles.stroke}
              strokeWidth={2}
              fill={`url(#${gradientId})`}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
