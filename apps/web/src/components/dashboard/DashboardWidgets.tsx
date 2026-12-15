'use client';

import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import React, { useMemo, useState } from 'react';

export interface CalendarEventItem {
  id: string;
  dateIso: string;
  title: string;
  subtitle?: string;
  href?: string;
  tone?: 'brand' | 'sun' | 'danger';
}

interface MiniCalendarWidgetProps {
  title?: string;
  events?: CalendarEventItem[];
}

const WEEKDAYS_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;

function toDateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function MiniCalendarWidget({
  title = 'Lịch học & Hạn nộp',
  events = [],
}: MiniCalendarWidgetProps) {
  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedKey, setSelectedKey] = useState(() =>
    toDateKey(today.getFullYear(), today.getMonth(), today.getDate()),
  );

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of events) {
      const parsed = new Date(ev.dateIso);
      if (Number.isNaN(parsed.getTime())) {
        continue;
      }
      const key = toDateKey(
        parsed.getFullYear(),
        parsed.getMonth(),
        parsed.getDate(),
      );
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    return map;
  }, [events]);

  const cells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const list: ({ day: number; key: string } | null)[] = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      list.push(null);
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      list.push({ day, key: toDateKey(viewYear, viewMonth, day) });
    }
    return list;
  }, [viewMonth, viewYear]);

  const todayKey = toDateKey(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectedEvents = eventsByDate.get(selectedKey) ?? [];
  const nextUpcoming = selectedEvents.length === 0 ? events[0] : undefined;

  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-sun-100 text-sun-800">
              <CalendarIcon className="h-4 w-4" />
            </span>
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Tháng trước"
              className="rounded-lg border border-brand-100 p-1 text-slate-600 transition hover:bg-brand-50 hover:text-brand-700"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[92px] text-center text-xs font-semibold text-slate-800">
              Tháng {viewMonth + 1}/{viewYear}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Tháng sau"
              className="rounded-lg border border-brand-100 p-1 text-slate-600 transition hover:bg-brand-50 hover:text-brand-700"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-400">
          {WEEKDAYS_VI.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>

        <div className="mt-1.5 grid grid-cols-7 gap-1 text-center">
          {cells.map((cell, index) => {
            if (!cell) {
              return <span key={`empty-${index}`} className="h-8" />;
            }
            const dayEvents = eventsByDate.get(cell.key) ?? [];
            const isSelected = selectedKey === cell.key;
            const isToday = todayKey === cell.key;
            const hasEvents = dayEvents.length > 0;

            return (
              <button
                key={cell.key}
                type="button"
                onClick={() => setSelectedKey(cell.key)}
                className={`relative mx-auto flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium transition ${
                  isSelected
                    ? 'bg-brand-600 font-bold text-white shadow-sm'
                    : isToday
                      ? 'border border-brand-400 bg-brand-50 font-semibold text-brand-800'
                      : hasEvents
                        ? 'bg-sun-100 font-semibold text-sun-800 hover:bg-sun-200'
                        : 'text-slate-700 hover:bg-brand-50'
                }`}
              >
                <span>{cell.day}</span>
                {hasEvents && !isSelected ? (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0.5 h-1 w-1 rounded-full bg-brand-600"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-brand-100 bg-brand-50/40 px-3 py-2.5 text-xs">
        {selectedEvents.length > 0 ? (
          <div className="space-y-1">
            <p className="font-semibold text-brand-800">
              {selectedEvents[0].title}
            </p>
            {selectedEvents[0].subtitle ? (
              <p className="text-[11px] text-slate-600">
                {selectedEvents[0].subtitle}
              </p>
            ) : null}
          </div>
        ) : nextUpcoming ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500">Sự kiện gần nhất</p>
              <p className="truncate font-semibold text-slate-800">
                {nextUpcoming.title}
              </p>
            </div>
            {nextUpcoming.href ? (
              <Link
                href={nextUpcoming.href}
                className="shrink-0 rounded-lg bg-brand-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-brand-700"
              >
                Mở
              </Link>
            ) : null}
          </div>
        ) : (
          <p className="text-[11px] text-slate-500">
            Không có lịch hạn nộp trong ngày đã chọn.
          </p>
        )}
      </div>
    </div>
  );
}

export interface BarChartItem {
  key: string;
  label: string;
  primary: number;
  secondary?: number;
  unit?: string;
}

interface VerticalBarChartWidgetProps {
  title: string;
  subtitle?: string;
  primaryLabel: string;
  secondaryLabel?: string;
  items: BarChartItem[];
  maxScale?: number;
}

export function VerticalBarChartWidget({
  title,
  subtitle,
  primaryLabel,
  secondaryLabel,
  items,
  maxScale,
}: VerticalBarChartWidgetProps) {
  const [activeKey, setActiveKey] = useState<string | null>(
    items[0]?.key ?? null,
  );

  const computedMax = useMemo(() => {
    if (maxScale && maxScale > 0) {
      return maxScale;
    }
    const highest = Math.max(
      1,
      ...items.map((i) => Math.max(i.primary, i.secondary ?? 0)),
    );
    return highest;
  }, [items, maxScale]);

  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          ) : null}
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-brand-600" />
            <span>{primaryLabel}</span>
          </span>
          {secondaryLabel ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-sun-300" />
              <span>{secondaryLabel}</span>
            </span>
          ) : null}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="flex h-40 items-center justify-center text-xs text-slate-400">
          Chưa có dữ liệu biểu đồ
        </div>
      ) : (
        <div className="mt-5 grid auto-cols-fr grid-flow-col items-end gap-3 pt-4">
          {items.map((item) => {
            const pHeight = Math.round((item.primary / computedMax) * 100);
            const sHeight =
              item.secondary !== undefined
                ? Math.round((item.secondary / computedMax) * 100)
                : 0;
            const isActive = activeKey === item.key;
            const unit = item.unit ?? '';

            return (
              <div
                key={item.key}
                onMouseEnter={() => setActiveKey(item.key)}
                onClick={() => setActiveKey(item.key)}
                className="group relative flex cursor-pointer flex-col items-center gap-2"
              >
                {isActive ? (
                  <div className="z-10 whitespace-nowrap rounded-lg bg-brand-900 px-2 py-1 text-[10px] font-semibold text-white shadow-md">
                    <span>
                      {item.primary}
                      {unit}
                    </span>
                    {item.secondary !== undefined ? (
                      <span className="ml-1.5 text-sun-200">
                        · {item.secondary}
                        {unit}
                      </span>
                    ) : null}
                  </div>
                ) : (
                  <span className="text-[11px] font-semibold text-slate-500">
                    {item.primary}
                    {unit}
                  </span>
                )}

                <div className="flex h-36 w-full max-w-[54px] items-end justify-center gap-1 rounded-xl bg-brand-50/70 p-1.5">
                  <div
                    className="w-full rounded-lg bg-gradient-to-t from-brand-700 to-brand-500 transition-all duration-300"
                    style={{
                      height: `${item.primary > 0 ? Math.max(10, pHeight) : 0}%`,
                    }}
                  />
                  {item.secondary !== undefined ? (
                    <div
                      className="w-full rounded-lg bg-sun-300 transition-all duration-300"
                      style={{
                        height: `${item.secondary > 0 ? Math.max(10, sHeight) : 0}%`,
                      }}
                    />
                  ) : null}
                </div>

                <span
                  className={`max-w-full truncate text-[11px] font-semibold ${
                    isActive ? 'text-brand-700' : 'text-slate-500'
                  }`}
                  title={item.label}
                >
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface PerformanceGaugeWidgetProps {
  title: string;
  subtitle?: string;
  value: number | null;
  maxValue?: number;
  suffix?: string;
  caption?: string;
}

export function PerformanceGaugeWidget({
  title,
  subtitle,
  value,
  maxValue = 10,
  suffix = '',
  caption,
}: PerformanceGaugeWidgetProps) {
  const ratio =
    value !== null && maxValue > 0
      ? Math.min(1, Math.max(0, value / maxValue))
      : 0;

  const radius = 64;
  const circumference = Math.PI * radius;
  const strokeOffset = circumference * (1 - ratio);

  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-brand-900/[0.08] bg-white p-5 shadow-[0_2px_10px_rgba(17,74,34,0.03)]">
      <div>
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        {subtitle ? (
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        ) : null}
      </div>

      <div className="my-3 flex flex-col items-center justify-center">
        <div className="relative h-28 w-44">
          <svg viewBox="0 0 160 95" className="h-full w-full overflow-visible">
            <defs>
              <linearGradient id="lmsGaugeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#1E8E3E" />
                <stop offset="60%" stopColor="#55C67A" />
                <stop offset="100%" stopColor="#FDE047" />
              </linearGradient>
            </defs>
            <path
              d="M 16 80 A 64 64 0 0 1 144 80"
              fill="none"
              stroke="#E2F6E9"
              strokeWidth="14"
              strokeLinecap="round"
            />
            <path
              d="M 16 80 A 64 64 0 0 1 144 80"
              fill="none"
              stroke="url(#lmsGaugeGradient)"
              strokeWidth="14"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeOffset}
              className="transition-all duration-500"
            />
          </svg>
          <div className="absolute inset-x-0 bottom-1 text-center">
            <p className="text-2xl font-bold tracking-tight text-slate-900">
              {value !== null
                ? `${maxValue === 10 ? value.toFixed(2) : Math.round(value)}${suffix}`
                : '—'}
            </p>
          </div>
        </div>
      </div>

      {caption ? (
        <p className="rounded-xl bg-sun-50 px-3 py-2 text-center text-[11px] font-medium text-sun-800">
          {caption}
        </p>
      ) : null}
    </div>
  );
}
