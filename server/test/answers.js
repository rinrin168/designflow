// Example AI answers, written by hand for tests. They are never shown to visitors.
export const finding = (more = {}) => ({
  title: 'Total is detached from the order', category: 'Spacing', severity: 'minor', confidence: 'medium',
  region: { x: 20, y: 300, width: 300, height: 40 },
  explanation: 'The total sits closer to the discount field than to the lines it adds up.',
  suggestion: 'Move the total up to the order lines.', ...more,
});
