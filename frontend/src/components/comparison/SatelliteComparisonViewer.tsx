import React, { useId, useState } from 'react';
import { Columns2, Maximize2, MoveHorizontal, Minimize2, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { Button } from '../ui/primitives';
import { cn } from '../../lib/utils';

interface LayerOption {
  id: string;
  label: string;
  src: string | null;
  fallbackText?: string;
}

interface Props {
  leftLabel: string;
  leftSrc: string | null;
  rightLabel: string;
  rightSrc: string | null;
  leftFallbackText?: string;
  rightFallbackText?: string;
  extraRightLayers?: LayerOption[];
  title?: string;
}

export function SatelliteComparisonViewer({
  leftLabel,
  leftSrc,
  rightLabel,
  rightSrc,
  leftFallbackText,
  rightFallbackText,
  extraRightLayers,
  title = 'Satellite Imagery Comparison',
}: Props) {
  const [mode, setMode] = useState<'slider' | 'side-by-side'>('slider');
  const [sliderPct, setSliderPct] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [selectedRightId, setSelectedRightId] = useState<string>('default');
  const sliderId = useId();

  const activeRight =
    extraRightLayers?.find((l) => l.id === selectedRightId) ?? {
      id: 'default',
      label: rightLabel,
      src: rightSrc,
      fallbackText: rightFallbackText,
    };

  const renderPlaceholder = (label: string, text?: string) => (
    <div className="flex h-full min-h-[260px] w-full flex-col items-center justify-center rounded-xl border border-dashed border-[#69AEE8] bg-[#F3F8FD] p-6 text-center">
      <p className="text-sm font-semibold text-[#174A73]">{label}</p>
      <p className="mt-1 max-w-xs text-xs text-[#718078]">
        {text || 'Browser preview unavailable for raw GeoTIFF until decoded by the backend Rasterio pipeline.'}
      </p>
    </div>
  );

  const stage = (
    <div
      className={cn(
        'rounded-2xl border border-[#DFE7E3] border-t-[3px] border-t-[#2563A6] bg-[#FFFFFF] p-4 shadow-[0_6px_22px_rgba(23,74,115,0.06)]',
        fullscreen && 'fixed inset-4 z-50 flex flex-col overflow-auto shadow-2xl'
      )}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-[#174A73]">{title}</h4>
          <p className="text-xs text-[#718078]">
            Compare {leftLabel} vs. {activeRight.label} · Zoom {zoom.toFixed(1)}×
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {extraRightLayers && extraRightLayers.length > 0 && (
            <div
              className="flex rounded-lg border border-[#DFE7E3] bg-[#F2F8F3] p-0.5"
              role="tablist"
              aria-label="Comparison overlay layer"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedRightId === 'default'}
                onClick={() => setSelectedRightId('default')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                  selectedRightId === 'default'
                    ? 'bg-[#E8F4EC] text-[#276749]'
                    : 'text-[#718078] hover:text-[#263A36]'
                )}
              >
                {rightLabel}
              </button>
              {extraRightLayers.map((layer) => (
                <button
                  key={layer.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedRightId === layer.id}
                  onClick={() => setSelectedRightId(layer.id)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                    selectedRightId === layer.id
                      ? 'bg-[#E8F4EC] text-[#276749]'
                      : 'text-[#718078] hover:text-[#263A36]'
                  )}
                >
                  {layer.label}
                </button>
              ))}
            </div>
          )}

          <div
            className="flex rounded-lg border border-[#DFE7E3] bg-[#F3F8FD] p-0.5"
            role="tablist"
            aria-label="Comparison mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'slider'}
              onClick={() => setMode('slider')}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                mode === 'slider'
                  ? 'bg-[#EAF4FC] text-[#2563A6]'
                  : 'text-[#718078] hover:text-[#263A36]'
              )}
            >
              <MoveHorizontal size={13} /> Slider
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'side-by-side'}
              onClick={() => setMode('side-by-side')}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                mode === 'side-by-side'
                  ? 'bg-[#EAF4FC] text-[#2563A6]'
                  : 'text-[#718078] hover:text-[#263A36]'
              )}
            >
              <Columns2 size={13} /> Side-by-Side
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-[#DFE7E3] bg-[#F6F8F7] px-1.5 py-0.5">
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              aria-label="Zoom out"
              disabled={zoom <= 1}
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
            >
              <ZoomOut size={13} />
            </Button>
            <span className="min-w-[38px] text-center font-mono text-xs font-semibold text-[#263A36]">
              {zoom.toFixed(1)}×
            </span>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              aria-label="Zoom in"
              disabled={zoom >= 3}
              onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
            >
              <ZoomIn size={13} />
            </Button>
            {zoom > 1 && (
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                aria-label="Reset zoom"
                onClick={() => setZoom(1)}
              >
                <RotateCcw size={12} />
              </Button>
            )}
          </div>

          <Button
            size="sm"
            variant="softBlue"
            className="h-8"
            onClick={() => setFullscreen((f) => !f)}
          >
            {fullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            {fullscreen ? 'Exit' : 'Full screen'}
          </Button>
        </div>
      </div>

      {mode === 'slider' ? (
        <div className="space-y-3">
          {leftSrc && activeRight.src ? (
            <div className="relative mx-auto overflow-auto rounded-xl border border-[#DFE7E3] bg-[#E9EEEC]">
              <div
                className="relative mx-auto w-full select-none overflow-hidden"
                style={{
                  maxHeight: fullscreen ? '72vh' : '460px',
                  aspectRatio: '1 / 1',
                  maxWidth: fullscreen ? '72vh' : '540px',
                }}
              >
                <img
                  src={activeRight.src}
                  alt={activeRight.label}
                  className="h-full w-full object-contain transition-transform duration-150"
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                />
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
                >
                  <img
                    src={leftSrc}
                    alt={leftLabel}
                    className="h-full w-full object-contain transition-transform duration-150"
                    style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                  />
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-[#2563A6] shadow-[0_0_10px_rgba(37,99,166,0.45)]"
                  style={{ left: `${sliderPct}%` }}
                >
                  <div className="absolute top-1/2 -left-3.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#2563A6] bg-[#FFFFFF] text-[#2563A6] shadow-md">
                    <MoveHorizontal size={13} />
                  </div>
                </div>
                <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-md border border-[#69AEE8]/50 bg-[#FFFFFF]/95 px-2.5 py-0.5 text-[11px] font-bold text-[#174A73] shadow-xs">
                  {leftLabel}
                </span>
                <span className="pointer-events-none absolute top-2.5 right-2.5 rounded-md border border-[#8BBFA5]/60 bg-[#FFFFFF]/95 px-2.5 py-0.5 text-[11px] font-bold text-[#276749] shadow-xs">
                  {activeRight.label}
                </span>
              </div>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {renderPlaceholder(leftLabel, leftFallbackText)}
              {renderPlaceholder(activeRight.label, activeRight.fallbackText)}
            </div>
          )}

          {leftSrc && activeRight.src && (
            <div className="flex items-center gap-3 px-1">
              <label htmlFor={sliderId} className="whitespace-nowrap text-xs font-semibold text-[#718078]">
                Comparison split ({sliderPct}%)
              </label>
              <input
                id={sliderId}
                type="range"
                min={0}
                max={100}
                value={sliderPct}
                aria-valuetext={`${sliderPct}% ${leftLabel}`}
                onChange={(e) => setSliderPct(Number(e.target.value))}
                className="ts-slider"
                style={{ '--slider-progress': `${sliderPct}%` } as React.CSSProperties}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-[#2563A6]">
              <span>{leftLabel}</span>
              <span className="rounded-full bg-[#EAF4FC] px-2 py-0.5 text-[10px] font-semibold text-[#174A73]">
                Baseline
              </span>
            </div>
            <div className="overflow-auto rounded-xl border border-[#DFE7E3] border-t-4 border-t-[#2563A6] bg-[#F3F8FD] p-2 shadow-xs">
              {leftSrc ? (
                <img
                  src={leftSrc}
                  alt={leftLabel}
                  className="mx-auto max-h-[380px] w-full object-contain transition-transform duration-150"
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                />
              ) : (
                renderPlaceholder(leftLabel, leftFallbackText)
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-[#276749]">
              <span>{activeRight.label}</span>
              <span className="rounded-full bg-[#E8F4EC] px-2 py-0.5 text-[10px] font-semibold text-[#276749]">
                Comparison Target
              </span>
            </div>
            <div className="overflow-auto rounded-xl border border-[#DFE7E3] border-t-4 border-t-[#35A879] bg-[#F2F8F3] p-2 shadow-xs">
              {activeRight.src ? (
                <img
                  src={activeRight.src}
                  alt={activeRight.label}
                  className="mx-auto max-h-[380px] w-full object-contain transition-transform duration-150"
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                />
              ) : (
                renderPlaceholder(activeRight.label, activeRight.fallbackText)
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {fullscreen && (
        <div
          className="fixed inset-0 z-40 bg-[#174A73]/30 backdrop-blur-xs"
          aria-hidden="true"
          onClick={() => setFullscreen(false)}
        />
      )}
      {stage}
    </>
  );
}
