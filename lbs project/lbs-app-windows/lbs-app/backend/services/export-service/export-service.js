function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function createExportService({ runService }) {
  return {
    async run(id, format) {
      const run = await runService.get(id);
      if (!run) return null;
      if (format === 'json') return { contentType: 'application/json', body: JSON.stringify(run, null, 2), extension: 'json' };
      const rows = [
        ['field', 'value'],
        ['runId', run.id],
        ['algorithm', run.algorithmKey],
        ['scenario', run.scenarioKey],
        ['seed', run.seed],
        ['runtimeMode', run.runtimeMode],
        ['manifestHash', run.manifestHash],
        ['appVersion', run.appVersion],
        ['configuration', run.config],
        ['units', { responseTime: 'milliseconds', throughput: 'completed requests/second', rates: 'percent', imbalance: 'coefficient of variation' }],
        ...Object.entries(run.summary ?? {}),
      ];
      return { contentType: 'text/csv', body: rows.map((row) => row.map(csvEscape).join(',')).join('\n'), extension: 'csv' };
    },
  };
}
