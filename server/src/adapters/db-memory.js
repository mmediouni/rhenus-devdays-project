import { randomUUID } from 'node:crypto';

/**
 * In-memory database. With `persist` (see db-file.js) the same logic is saved to a
 * JSON file after every write, which gives a zero-setup database that survives
 * restarts (used for local runs and demos).
 *
 * @param {{ initial?: object, persist?: (state: object) => void }} [options]
 */
export function createMemoryDb({ initial, persist } = {}) {
  const state = {
    projects: initial?.projects || [],
    keys: initial?.keys || [],
    snapshots: initial?.snapshots || [],
    baselines: initial?.baselines || []
  };

  const save = () => {
    if (persist) persist(state);
  };

  const findBaseline = (projectId, pageKey, label) =>
    state.baselines.find((b) => b.projectId === projectId && b.pageKey === pageKey && b.label === label) || null;

  return {
    kind: persist ? 'file' : 'memory',

    async createProject(name) {
      const existing = state.projects.find((p) => p.name === name);
      if (existing) return existing;
      const p = { id: randomUUID(), name, createdAt: new Date().toISOString() };
      state.projects.push(p);
      save();
      return p;
    },

    async createKey({ projectId, name, hash, scopes }) {
      const k = { id: randomUUID(), projectId, name, hash, scopes, revokedAt: null };
      state.keys = state.keys.filter((x) => x.hash !== hash);
      state.keys.push(k);
      save();
      return k;
    },

    async findKeyByHash(hash) {
      return state.keys.find((k) => k.hash === hash) || null;
    },

    async insertSnapshot(s) {
      const row = { id: randomUUID(), createdAt: new Date().toISOString(), note: null, ...s };
      state.snapshots.push(row);
      save();
      return row;
    },

    async getSnapshot(projectId, id) {
      return state.snapshots.find((s) => s.projectId === projectId && s.id === id) || null;
    },

    async latestSnapshot(projectId, pageKey, label) {
      for (let i = state.snapshots.length - 1; i >= 0; i--) {
        const s = state.snapshots[i];
        if (s.projectId === projectId && s.pageKey === pageKey && s.label === label) return s;
      }
      return null;
    },

    async timeline(projectId, pageKey, label, limit = 50) {
      return state.snapshots
        .filter((s) => s.projectId === projectId && s.pageKey === pageKey && (!label || s.label === label))
        .slice(-limit)
        .reverse();
    },

    async listPages(projectId) {
      const map = new Map();
      for (const s of state.snapshots) {
        if (s.projectId !== projectId) continue;
        const k = `${s.pageKey}|${s.label}`;
        const cur = map.get(k) || { pageKey: s.pageKey, label: s.label, count: 0 };
        cur.count++;
        cur.lastAt = s.createdAt;
        cur.lastVerdict = s.verdict;
        map.set(k, cur);
      }
      return [...map.values()].sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1));
    },

    async getBaseline(projectId, pageKey, label) {
      return findBaseline(projectId, pageKey, label);
    },

    async setBaseline({ projectId, pageKey, label, snapshotId, approvedBy }) {
      state.baselines = state.baselines.filter(
        (b) => !(b.projectId === projectId && b.pageKey === pageKey && b.label === label)
      );
      const row = { projectId, pageKey, label, snapshotId, approvedBy: approvedBy || null, approvedAt: new Date().toISOString() };
      state.baselines.push(row);
      save();
      return row;
    },

    async updateSnapshotNote(projectId, id, note) {
      const s = await this.getSnapshot(projectId, id);
      if (!s) return null;
      s.note = note;
      save();
      return s;
    },

    async close() {}
  };
}
