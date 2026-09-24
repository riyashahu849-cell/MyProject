import { randomUUID } from 'node:crypto';
import { createWorkloadManifest } from '../../../simulator/traffic/workload-manifest/workload-manifest.js';
import { createComparisonRepository } from '../../db/repositories/comparison-repository/comparison-repository.js';

function explanation(scenarioKey, result, baseline) {
  const delta = baseline ? Math.round(result.summary.p95ResponseMs - baseline.summary.p95ResponseMs) : 0;
  const descriptions = {
    steady: 'Equal capacities and similar request durations reward simple, predictable distribution.',
    burst: 'The burst phase makes queue growth and recovery more important than average request count.',
    'unequal-capacity': 'Capacity-aware weights should be judged by queueing and p95 latency, not equal request counts.',
    'variable-duration': 'Long jobs make active work more informative than turn order.',
    'slow-server': 'A latency-aware algorithm can redirect work after enough slow responses provide feedback.',
    'failure-recovery': 'Availability depends first on excluding unhealthy servers and safely retrying affected work.',
    'sticky-clients': 'Affinity is useful when repeat clients should reach the same server, even if counts are less even.',
  };
  return `${descriptions[scenarioKey] ?? 'This result applies to the selected workload only.'}${baseline && result.algorithmKey !== baseline.algorithmKey ? ` Its p95 was ${Math.abs(delta)} ms ${delta <= 0 ? 'lower' : 'higher'} than ${baseline.algorithmKey} in this run.` : ''}`;
}

export function createComparisonService({ pool, runService, eventPublisher }) {
  const repository = createComparisonRepository(pool);
  const active = new Map();
  const scheduleCleanup = (id) => setTimeout(() => active.delete(id), 60_000).unref?.();

  return {
    async start(config) {
      const id = randomUUID();
      const manifest = createWorkloadManifest(config);
      await repository.create({
        id,
        scenarioKey: config.scenarioKey,
        seed: String(config.seed),
        workloadHash: manifest.hash,
        algorithmKeys: config.algorithmKeys,
        status: 'running',
        config: { ...config, workloadManifest: manifest },
      });
      active.set(id, { id, status: 'running', completed: 0, total: config.algorithmKeys.length, results: [] });

      setTimeout(async () => {
        const state = active.get(id);
        try {
          for (const algorithmKey of config.algorithmKeys) {
            if (state.cancelRequested) break;
            const { result } = await runService.executeNow({ ...config, algorithmKey, name: `${algorithmKey} comparison` }, { comparisonId: id, manifest });
            state.results.push(result);
            state.completed += 1;
            eventPublisher.publishComparison(id, { ...state, results: state.results.map(({ events, attemptResults, metricSamples, ...summary }) => summary) });
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          if (state.cancelRequested) {
            state.status = 'stopped';
            await repository.finalize(id, 'stopped', { stoppedAfter: state.completed, workloadHash: manifest.hash });
            eventPublisher.publishComparison(id, state);
            scheduleCleanup(id);
            return;
          }
          const baseline = state.results.find((result) => result.algorithmKey === 'round-robin') ?? state.results[0];
          const baselineForComparison = { ...baseline, summary: baseline.summary.comparisonWindow ?? baseline.summary };
          const summary = {
            manifestHash: manifest.hash,
            scenarioKey: config.scenarioKey,
            seed: String(config.seed),
            warmupMs: manifest.warmupMs,
            results: state.results.map((result) => ({
              runId: result.id,
              algorithmKey: result.algorithmKey,
              summary: result.summary.comparisonWindow ?? result.summary,
              explanation: explanation(config.scenarioKey, { ...result, summary: result.summary.comparisonWindow ?? result.summary }, baselineForComparison),
            })),
          };
          state.status = 'completed';
          state.summary = summary;
          await repository.finalize(id, 'completed', summary);
          eventPublisher.publishComparison(id, state);
          scheduleCleanup(id);
        } catch (error) {
          state.status = 'failed';
          state.error = error.message;
          await repository.finalize(id, 'failed', { error: error.message });
          eventPublisher.publishComparison(id, state);
          scheduleCleanup(id);
        }
      }, 100);
      return { id, status: 'running', workloadHash: manifest.hash };
    },
    async get(id) {
      return active.get(id) ?? repository.get(id);
    },
    async stop(id) {
      const state = active.get(id);
      if (!state || state.status !== 'running') return false;
      state.cancelRequested = true;
      return true;
    },
    async snapshot(id) {
      return this.get(id);
    },
  };
}
