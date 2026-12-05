// How a test statistic and its p value are printed. Used by the build for
// field values and by the dashboard for the table and the CSV export.

export const fmtP = p => (p < 0.001 ? 'p < .001' : 'p = ' + p.toFixed(3).replace(/^0/, ''));

// `wrap` decorates the statistic's letter, e.g. to set it in italics.
export const fmtStat = (t, wrap = s => s) =>
  `${wrap(t.stat)}(${t.stat === 'F' ? t.df1 + ',' : ''}${t.df2}) = ${t.value.toFixed(2)}`;
