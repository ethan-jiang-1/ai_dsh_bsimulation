/** Count a Basis item list by status; null when the list is not an array. */
export function basisCounts(items) {
  if (!Array.isArray(items)) return null;
  const count = (status) => items.filter((item) => item && item.status === status).length;
  return {
    total: items.length,
    usable: count('usable'),
    conditional: count('conditional'),
    missing: count('missing'),
    conflicting: count('conflicting'),
  };
}
