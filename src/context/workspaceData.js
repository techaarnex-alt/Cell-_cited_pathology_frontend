const overview = ['patients', 'reports'];
const booking = [...overview, 'doctors', 'tests', 'groups'];
const resources = {
  dashboard: overview,
  patients: booking,
  newreport: booking,
  doctors: ['doctors', 'reports', 'patients'],
  billing: [...overview, 'lab'],
  reports: [...overview, 'lab'],
  results: [...overview, 'drafts', 'groups', 'lab'],
  business: overview,
  profile: ['me', 'lab'],
  setting: ['me'],
  preview: ['lab'],
  invoice: ['lab'],
};

async function drafts(api) {
  const reports = [];
  const limit = 100;
  for (let page = 1; ; page += 1) {
    const rows = await api.getReports({ status: 'Draft', page, limit });
    reports.push(...rows);
    if (rows.length < limit) return reports;
  }
}

// One loader per mounted account. Share concurrent reads, never cache completed results.
export function createWorkspaceLoader(api) {
  const pending = new Map();
  const requests = {
    patients: () => api.getPatients({ limit: 100 }),
    reports: () => api.getReports({ limit: 100 }),
    drafts: () => drafts(api),
    doctors: () => api.getDoctors(),
    tests: () => api.getTests(),
    groups: () => api.getTestGroups(),
    lab: () => api.getLaboratory(),
    me: () => api.getMe(),
  };
  return async view => {
    const keys = resources[view] || [];
    const entries = await Promise.all(keys.map(async key => {
      if (!pending.has(key)) {
        const read = Promise.resolve().then(requests[key]).catch(() => null)
          .finally(() => pending.delete(key));
        pending.set(key, read);
      }
      return [key, await pending.get(key)];
    }));
    return Object.fromEntries(entries);
  };
}
