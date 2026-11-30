export const maker = '演示制定员甲';
export const implementer = '演示落实员乙';
export const alternate = '演示制定员丙';
export const unit = '示例工坊甲（虚构）';

export type Person = {
  id: string;
  name: string;
  unit: string;
  roles: string[];
  enabled: boolean;
  deleted: boolean;
  canHandleTicket: boolean;
};

export const people: Person[] = [
  {
    id: 'maker',
    name: maker,
    unit,
    roles: ['制定人', '车间班长'],
    enabled: true,
    deleted: false,
    canHandleTicket: true,
  },
  {
    id: 'worker',
    name: implementer,
    unit,
    roles: ['落实人'],
    enabled: true,
    deleted: false,
    canHandleTicket: true,
  },
  {
    id: 'alternate',
    name: alternate,
    unit,
    roles: ['制定人', '巡检员'],
    enabled: true,
    deleted: false,
    canHandleTicket: false,
  },
];

export function matchesRole(person: Person, role: string) {
  if (!person.enabled || person.deleted) return false;
  return role === '不限角色'
    ? person.canHandleTicket
    : person.roles.includes(role);
}

export function roleMemberCount(role: string) {
  return people.filter((person) => matchesRole(person, role)).length;
}
