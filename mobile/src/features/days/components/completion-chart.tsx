import { useMemo, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { BarChart } from 'react-native-gifted-charts';
import { H4, Paragraph, SizableText, useTheme, XStack, YStack } from 'tamagui';

import { ChunkyButton, ChunkyCard } from '@/components/ui';

import {
  buildCompletionSeries,
  CHART_RANGES,
  type ChartRange,
  type CompletionSeries,
} from '../completion-series';
import type { Day } from '../types';

const CHART_HEIGHT = 160;
const Y_LABEL_WIDTH = 28;
const END_PAD = 12;

type CompletionChartProps = {
  days: readonly Day[];
  /** `YYYY-MM-DD`: the chart ends here. */
  today: string;
};

/** Rounds the axis top up to a tidy number, so 4 gridlines land on whole values. */
function axisMax(max: number) {
  if (max <= 4) return 4;
  const step = Math.ceil(max / 4);
  return step * 4;
}

/**
 * "Tasks completed": one bar per day (week, month) or per month (year), on the History screen.
 * Single series, so one color and no legend; tap a bar for its exact numbers. A summary line and
 * a table view carry the same numbers as text.
 */
export function CompletionChart({ days, today }: CompletionChartProps) {
  const theme = useTheme();
  const [range, setRange] = useState<ChartRange>('week');
  const [selected, setSelected] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const [width, setWidth] = useState(0);

  const series = useMemo(() => buildCompletionSeries(days, range, today), [days, range, today]);
  const span = CHART_RANGES.find((r) => r.value === range)!.span;
  const summary = `${series.total} ${series.total === 1 ? 'task' : 'tasks'} in ${span} · ${series.averagePerDay.toFixed(1)} per day`;

  const changeRange = (next: ChartRange) => {
    setRange(next);
    setSelected(null);
  };

  return (
    <ChunkyCard gap="3" testID="completion-chart">
      <XStack alignItems="center" justifyContent="space-between" gap="2">
        <H4>Tasks completed</H4>
        <ChunkyButton
          size="sm"
          onPress={() => setAsTable((value) => !value)}
          aria-label={asTable ? 'Show as chart' : 'Show as table'}
        >
          {asTable ? 'Chart' : 'Table'}
        </ChunkyButton>
      </XStack>

      <XStack gap="2">
        {CHART_RANGES.map((option) => (
          <ChunkyButton
            key={option.value}
            size="sm"
            flex={1}
            tone={option.value === range ? 'primary' : 'neutral'}
            onPress={() => changeRange(option.value)}
            aria-label={option.label}
            aria-selected={option.value === range}
          >
            {option.label}
          </ChunkyButton>
        ))}
      </XStack>

      <Paragraph size="2" color="placeholder-color">
        {summary}
      </Paragraph>

      {asTable ? (
        <ChartTable series={series} />
      ) : (
        <YStack
          onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
          aria-label={`Bar chart. ${summary}`}
        >
          {width > 0 ? (
            <Bars
              series={series}
              width={width}
              selected={selected}
              onSelect={setSelected}
              colors={{
                bar: theme['chart-bar']?.val,
                selected: theme.color?.val,
                axis: theme['placeholder-color']?.val,
                grid: theme.divider?.val,
              }}
            />
          ) : null}
          <SizableText
            size="2"
            color={selected === null ? 'placeholder-color' : 'color'}
            minHeight={20}
          >
            {selected === null ? `Tap a bar for details.` : series.buckets[selected]?.description}
          </SizableText>
        </YStack>
      )}
    </ChunkyCard>
  );
}

type BarsProps = {
  series: CompletionSeries;
  width: number;
  selected: number | null;
  onSelect: (index: number) => void;
  colors: { bar?: string; selected?: string; axis?: string; grid?: string };
};

function Bars({ series, width, selected, onSelect, colors }: BarsProps) {
  const count = series.buckets.length;
  // Share the width: bars take 60% of each slot, gaps 40% (at least 2px). END_PAD keeps room after
  // the last bar, so its label (wider than a narrow month-view slot) isn't cut off at the edge.
  const plot = Math.max(0, width - Y_LABEL_WIDTH - 12);
  const slot = (plot - END_PAD) / count;
  const barWidth = Math.max(3, slot * 0.6);
  const spacing = Math.max(2, slot - barWidth);

  const data = series.buckets.map((bucket, index) => ({
    value: bucket.value,
    label: bucket.label,
    frontColor: index === selected ? colors.selected : colors.bar,
  }));

  return (
    <BarChart
      data={data}
      width={plot}
      height={CHART_HEIGHT}
      barWidth={barWidth}
      spacing={spacing}
      initialSpacing={spacing / 2}
      endSpacing={END_PAD}
      maxValue={axisMax(series.max)}
      noOfSections={4}
      barBorderTopLeftRadius={4}
      barBorderTopRightRadius={4}
      yAxisLabelWidth={Y_LABEL_WIDTH}
      yAxisThickness={0}
      xAxisThickness={1}
      xAxisColor={colors.axis}
      rulesColor={colors.grid}
      rulesType="dashed"
      yAxisTextStyle={{ color: colors.axis, fontSize: 11 }}
      xAxisLabelTextStyle={{ color: colors.axis, fontSize: 10 }}
      labelWidth={Math.max(slot, 18)}
      disableScroll
      onPress={(_item: unknown, index: number) => onSelect(index)}
    />
  );
}

/** The same numbers as text: one row per bar, newest first. */
function ChartTable({ series }: { series: CompletionSeries }) {
  return (
    <YStack gap="1">
      {[...series.buckets].reverse().map((bucket) => (
        <XStack
          key={bucket.key}
          testID="chart-table-row"
          justifyContent="space-between"
          paddingVertical="1"
          borderBottomWidth={1}
          borderColor="divider"
        >
          <SizableText size="2">{bucket.description}</SizableText>
        </XStack>
      ))}
    </YStack>
  );
}
