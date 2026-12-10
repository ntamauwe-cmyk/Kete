import { checklistMilestones } from './checklist-milestones.js';

export function readChecklist(markdown, milestones = checklistMilestones) {
  const groups = [];
  let section = null;
  let group = null;
  for (const line of markdown.split(/\r?\n/)) {
    const sectionHeading = line.match(/^## (\d+)\. (.+)$/);
    const groupHeading = line.match(/^### ([A-Z])\. (.+)$/);
    const item = line.match(/^(\s*)- \[([xX ])\] (.+)$/);
    if (sectionHeading) {
      section = { id: sectionHeading[1], name: sectionHeading[2] };
      group = section.id === '1' ? null : { ...section, items: [] };
      if (group) groups.push(group);
    } else if (section?.id === '1' && groupHeading) {
      group = { id: section.id + groupHeading[1], name: groupHeading[2], items: [] };
      groups.push(group);
    } else if (/^## /.test(line)) {
      section = null;
      group = null;
    } else if (group && item) {
      const index = group.items.length;
      const checked = item[2].toLowerCase() === 'x';
      const [percentage, next, ownerAction] = milestones[group.id]?.[index] || [];
      if (![0, 25, 50, 75, 100].includes(percentage) || (!checked && percentage === 100) || !next?.trim()) {
        throw new Error(`Invalid checklist milestone for ${group.id} item ${index + 1}.`);
      }
      group.items.push({
        name: item[3], nested: Boolean(item[1]), percent: checked ? 100 : percentage,
        next, ownerAction: checked ? null : ownerAction || null
      });
    }
  }
  const keys = Object.keys(milestones);
  if (groups.length !== keys.length || keys.some(id => !groups.some(group => group.id === id && group.items.length === milestones[id].length))) {
    throw new Error('Checklist groups and milestone entries must match.');
  }
  return groups;
}

export function summarizeChecklist(groups) {
  const items = groups.flatMap(group => group.items);
  return {
    items: items.length,
    checked: items.filter(item => item.percent === 100).length,
    awaitingInput: items.filter(item => item.ownerAction).length,
    percent: items.length ? Math.round(items.reduce((sum, item) => sum + item.percent, 0) / items.length * 10) / 10 : 0
  };
}
