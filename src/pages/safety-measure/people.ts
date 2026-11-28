export const maker = '演示制定员甲';
export const implementer = '演示落实员乙';
export const alternate = '演示制定员丙';
export const unit = '示例工坊甲（虚构）';

export const people = [
  { id: 'maker', name: maker, unit, roles: ['制定人', '监护人'] },
  { id: 'worker', name: implementer, unit, roles: ['落实人'] },
  { id: 'alternate', name: alternate, unit, roles: ['制定人', '监护人'] },
];

export function roleMemberCount(role: string) {
  return people.filter((person) => person.roles.includes(role)).length;
}
