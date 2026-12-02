import { fireEvent, screen } from '@testing-library/react-native';
import { renderWithProviders } from '@/test-utils/render';

import { CompletionChart } from '../components/completion-chart';
import type { Day } from '../types';

/**
 * The chart library draws SVG, which tests can't tap reliably. This stand-in renders one
 * pressable item per bar, with the same `data` and `onPress(item, index)` contract.
 */
jest.mock('react-native-gifted-charts', () => {
  const { Pressable: P, Text: T, View } = jest.requireActual('react-native');
  return {
    BarChart: ({
      data,
      onPress,
    }: {
      data: { value: number; label?: string }[];
      onPress?: (item: unknown, index: number) => void;
    }) => (
      <View testID="bar-chart">
        {data.map((item, index) => (
          <P key={index} testID={`bar-${index}`} onPress={() => onPress?.(item, index)}>
            <T>{`${item.label ?? ''}:${item.value}`}</T>
          </P>
        ))}
      </View>
    ),
  };
});
const TODAY = '2026-12-02';

function day(date: string, completed: number, total = 5): Day {
  return {
    id: `d-${date}`,
    date,
    createdAt: `${date}T20:00:00.000Z`,
    tasks: Array.from({ length: total }, (_, i) => ({
      taskId: `t${i}`,
      title: `Task ${i}`,
      completed: i < completed,
    })),
  };
}

const DAYS = [
  day('2026-12-02', 3),
  day('2026-12-01', 5),
  day('2026-11-03', 2),
  day('2026-06-15', 4),
];
const bars = () => screen.getAllByTestId(/^bar-\d+$/);

/** Renders the chart and reports a width, as the device does on its first layout pass. */
async function renderChart() {
  await renderWithProviders(<CompletionChart days={DAYS} today={TODAY} />);
  await fireEvent(screen.getByLabelText(/^Bar chart\./), 'layout', {
    nativeEvent: { layout: { width: 360, height: 200, x: 0, y: 0 } },
  });
}

describe('CompletionChart', () => {
  it('shows the last 7 days by default, with a summary of the numbers', async () => {
    await renderChart();

    expect(screen.getByText('Tasks completed')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Week' })).toBeSelected();
    expect(bars()).toHaveLength(7);
    expect(screen.getByText('8 tasks in the last 7 days · 1.1 per day')).toBeOnTheScreen();
  });

  it('changes scale: month (30 daily bars) and year (12 monthly bars)', async () => {
    await renderChart();

    await fireEvent.press(screen.getByRole('button', { name: 'Month' }));
    expect(screen.getByRole('button', { name: 'Month' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Week' })).not.toBeSelected();
    expect(bars()).toHaveLength(30);
    expect(screen.getByText('10 tasks in the last 30 days · 0.3 per day')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Year' }));
    expect(bars()).toHaveLength(12);
    expect(screen.getByText('14 tasks in the last 12 months · 0.0 per day')).toBeOnTheScreen();
  });

  it('tapping a bar shows its exact numbers', async () => {
    await renderChart();

    // Second-to-last bar of the week = 1 Dec, 5 of 5.
    await fireEvent.press(screen.getByTestId('bar-5'));
    expect(screen.getByText(/5 of 5 tasks/)).toBeOnTheScreen();

    // A day without a submission says so.
    await fireEvent.press(screen.getByTestId('bar-0'));
    expect(screen.getByText(/not submitted/)).toBeOnTheScreen();
  });

  it('offers the same numbers as a table', async () => {
    await renderChart();

    await fireEvent.press(screen.getByRole('button', { name: 'Show as table' }));
    expect(screen.queryByTestId('bar-chart')).not.toBeOnTheScreen();
    expect(screen.getAllByTestId('chart-table-row')).toHaveLength(7);
    expect(screen.getAllByText(/5 of 5 tasks/).length).toBeGreaterThan(0);

    await fireEvent.press(screen.getByRole('button', { name: 'Show as chart' }));
    expect(screen.getByTestId('bar-chart')).toBeOnTheScreen();
  });

  it('switching scale clears the selected bar', async () => {
    await renderChart();

    await fireEvent.press(screen.getByTestId('bar-5'));
    expect(screen.getByText(/5 of 5 tasks/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Month' }));
    expect(screen.queryByText(/5 of 5 tasks/)).not.toBeOnTheScreen();
  });
});
