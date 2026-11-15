// The props of the chart the show_chart tool draws in the chat (see
// ChartPartRenderer.jsx), from the tool's input: bar and line charts share a
// category axis and one series per name, a pie uses the first series only.
// Pure and unit-tested.

/** @returns {{ kind: string, title?: string, props: object }} */
export const chartProps = ({ kind, title, labels, series }) => {
  if (kind === "pie")
    return {
      kind,
      title,
      props: {
        series: [
          {
            data: labels.map((label, index) => ({
              id: index,
              label,
              value: series[0].values[index],
            })),
          },
        ],
      },
    };
  return {
    kind,
    title,
    props: {
      xAxis: [{ data: labels, scaleType: kind === "bar" ? "band" : "point" }],
      series: series.map(({ name, values }) => ({ label: name, data: values })),
    },
  };
};
